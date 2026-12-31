import {
  PLAN_MAX_ITEMS_PER_DAY,
  PLAN_MAX_ITEMS_PER_TRIP,
  dayInRange,
  moveWithinDay,
  orderDay,
  planCapError,
  type PlanCategory,
  type PlanItemInput,
  type PlanMove,
} from '@travelapp/core';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient, TripPlanItem } from '../generated/prisma/client';

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** Gün-gün plan items (spec docs/specs/2026-12-31-day-plan.md). Access is checked by the caller. */
export type PlanErrorCode = 'not_found' | 'day_full' | 'trip_full';

export class PlanError extends Error {
  constructor(
    readonly code: PlanErrorCode,
    readonly limit?: number,
  ) {
    super(code);
    this.name = 'PlanError';
  }
}

export interface PlanItemRecord {
  id: string;
  tripId: string;
  day: number | null;
  position: number;
  startTime: string | null;
  endTime: string | null;
  category: PlanCategory;
  title: string;
  place: string | null;
  note: string | null;
  createdById: string | null;
  updatedById: string | null;
  /** Current display name of the last editor (null without one or after their deletion). */
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type Row = TripPlanItem & { updatedBy: { displayName: string | null } | null };

const include = { updatedBy: { select: { displayName: true } } } as const;

function decrypt(r: Row): PlanItemRecord {
  const c = fieldCipher();
  return {
    id: r.id,
    tripId: r.tripId,
    day: r.day,
    position: r.position,
    startTime: r.startTime,
    endTime: r.endTime,
    category: r.category as PlanCategory,
    title: c.decrypt(r.title),
    place: c.decryptNullable(r.place),
    note: c.decryptNullable(r.note),
    createdById: r.createdById,
    updatedById: r.updatedById,
    updatedByName: r.updatedBy?.displayName?.trim() || null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const enc = (v: string | null) => (v ? fieldCipher().encrypt(v) : null);

function fields(input: PlanItemInput) {
  return {
    title: fieldCipher().encrypt(input.title),
    place: enc(input.place),
    note: enc(input.note),
    startTime: input.startTime,
    endTime: input.endTime,
    category: input.category,
  };
}

/** Serialises writes on one trip's plan (caps and positions stay consistent). */
async function lockTrip(tx: Tx, tripId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Trip" WHERE "id" = ${tripId} FOR UPDATE`;
}

const slim = (tx: Tx, tripId: string) =>
  tx.tripPlanItem.findMany({
    where: { tripId },
    select: { id: true, day: true, position: true, startTime: true, createdAt: true },
  });

/** Next manual position at the end of a day (or of Plansız). */
function endPosition(
  items: { day: number | null; position: number }[],
  day: number | null,
  days: number,
) {
  const inBucket = items.filter((i) => (day === null ? !dayInRange(i.day, days) : i.day === day));
  return inBucket.reduce((m, i) => Math.max(m, i.position + 1), 0);
}

function capOrThrow(code: ReturnType<typeof planCapError>) {
  if (code === 'trip_full') throw new PlanError('trip_full', PLAN_MAX_ITEMS_PER_TRIP);
  if (code === 'day_full') throw new PlanError('day_full', PLAN_MAX_ITEMS_PER_DAY);
}

/** Every item of the trip, decrypted (≤ 300). */
export async function listItems(db: Db | Tx, tripId: string): Promise<PlanItemRecord[]> {
  const rows = await db.tripPlanItem.findMany({
    where: { tripId },
    include,
    orderBy: [{ day: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(decrypt);
}

export async function countItems(db: Db, tripId: string) {
  return db.tripPlanItem.count({ where: { tripId } });
}

/** Adds an item at the end of its day; refused over 40 per day / 300 per trip. */
export async function createItem(
  db: Db,
  actorId: string,
  tripId: string,
  input: PlanItemInput,
  days: number,
): Promise<PlanItemRecord> {
  return db.$transaction(async (tx) => {
    await lockTrip(tx, tripId);
    const items = await slim(tx, tripId);
    capOrThrow(planCapError(items, input.day, days));
    const row = await tx.tripPlanItem.create({
      data: {
        tripId,
        day: input.day,
        position: endPosition(items, input.day, days),
        ...fields(input),
        createdById: actorId,
        updatedById: actorId,
      },
      include,
    });
    return decrypt(row);
  });
}

/** Saves all fields; a new day appends the item there (cap checked). Null when not found. */
export async function updateItem(
  db: Db,
  actorId: string,
  tripId: string,
  itemId: string,
  input: PlanItemInput,
  days: number,
): Promise<PlanItemRecord | null> {
  return db.$transaction(async (tx) => {
    await lockTrip(tx, tripId);
    const items = await slim(tx, tripId);
    const current = await tx.tripPlanItem.findFirst({ where: { id: itemId, tripId } });
    if (!current) return null;
    const sameDay =
      input.day === current.day || (input.day === null && !dayInRange(current.day, days));
    if (!sameDay) capOrThrow(planCapError(items, input.day, days, itemId));
    const row = await tx.tripPlanItem.update({
      where: { id: itemId },
      data: {
        ...fields(input),
        updatedById: actorId,
        ...(sameDay
          ? {}
          : {
              day: input.day,
              position: endPosition(
                items.filter((i) => i.id !== itemId),
                input.day,
                days,
              ),
            }),
      },
      include,
    });
    return decrypt(row);
  });
}

/**
 * One step up / down (positions of the day rewritten in display order) or to another day /
 * Plansız (appended). Returns false when the item is not found; a no-op step returns true.
 */
export async function moveItem(
  db: Db,
  actorId: string,
  tripId: string,
  itemId: string,
  move: PlanMove,
  days: number,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    await lockTrip(tx, tripId);
    const items = await slim(tx, tripId);
    const current = items.find((i) => i.id === itemId);
    if (!current) return false;
    if ('direction' in move) {
      const inDay = items.filter((i) =>
        dayInRange(current.day, days) ? i.day === current.day : !dayInRange(i.day, days),
      );
      const order = moveWithinDay(inDay, itemId, move.direction);
      if (!order) return true;
      for (const [position, it] of order.entries())
        if (it.position !== position || it.id === itemId)
          await tx.tripPlanItem.update({
            where: { id: it.id },
            data: { position, ...(it.id === itemId ? { updatedById: actorId } : {}) },
          });
      return true;
    }
    const target = move.day;
    const already = target === current.day || (target === null && !dayInRange(current.day, days));
    if (already) return true;
    capOrThrow(planCapError(items, target, days, itemId));
    await tx.tripPlanItem.update({
      where: { id: itemId },
      data: {
        day: target,
        position: endPosition(
          items.filter((i) => i.id !== itemId),
          target,
          days,
        ),
        updatedById: actorId,
      },
    });
    return true;
  });
}

export async function deleteItem(db: Db, tripId: string, itemId: string) {
  const { count } = await db.tripPlanItem.deleteMany({ where: { id: itemId, tripId } });
  return count > 0;
}

/**
 * After the trip dates change: items on days the trip no longer has move to Plansız (appended in
 * day order), never deleted. Caps do not apply to this move. Returns how many moved.
 */
export async function moveOutOfRange(db: Db | Tx, tripId: string, days: number) {
  const run = async (tx: Tx) => {
    const lost = await tx.tripPlanItem.findMany({
      where: { tripId, day: { gt: days } },
      select: { id: true, day: true, position: true, startTime: true, createdAt: true },
    });
    if (lost.length === 0) return 0;
    const loose = await tx.tripPlanItem.findMany({
      where: { tripId, day: null },
      select: { position: true },
    });
    let next = loose.reduce((m, i) => Math.max(m, i.position + 1), 0);
    const byDay = [...new Set(lost.map((i) => i.day))].sort((a, b) => (a ?? 0) - (b ?? 0));
    for (const d of byDay)
      for (const it of orderDay(lost.filter((i) => i.day === d)))
        await tx.tripPlanItem.update({
          where: { id: it.id },
          data: { day: null, position: next++ },
        });
    return lost.length;
  };
  return '$transaction' in db ? (db as Db).$transaction(run) : run(db);
}

/** Data export: plans of the user's own trips, and items they added on companions' trips. */
export async function exportPlans(db: Db, userId: string) {
  const rows = await db.tripPlanItem.findMany({
    where: { OR: [{ trip: { userId } }, { createdById: userId }] },
    include,
    orderBy: [{ tripId: 'asc' }, { day: 'asc' }, { position: 'asc' }],
  });
  return rows.map((r) => {
    const i = decrypt(r);
    return {
      tripId: i.tripId,
      day: i.day,
      position: i.position,
      startTime: i.startTime,
      endTime: i.endTime,
      category: i.category,
      title: i.title,
      place: i.place,
      note: i.note,
      addedByYou: i.createdById === userId,
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
    };
  });
}
