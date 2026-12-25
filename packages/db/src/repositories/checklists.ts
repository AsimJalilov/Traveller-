import { DEFAULT_VISA_KIND, staleCutoff, type ChecklistInput } from '@travelapp/core';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

const withItems = {
  items: { orderBy: { order: 'asc' } },
  destination: true,
  group: { select: { code: true, name: true } },
} satisfies Prisma.VisaChecklistInclude;

export type ChecklistWithItems = Prisma.VisaChecklistGetPayload<{ include: typeof withItems }>;

export class DuplicateChecklistError extends Error {
  constructor() {
    super('A checklist for this passport and destination already exists');
  }
}

const json = (v: unknown) => v as Prisma.InputJsonValue;
const jsonOrNull = (v: unknown) =>
  v === null || v === undefined ? Prisma.DbNull : (v as Prisma.InputJsonValue);

// ---------- Public ----------

/**
 * Country checklists available for one passport, with destination names (for the index page).
 * Shared group lists (Schengen documents) are shown on each member's page, not listed here.
 */
export async function listChecklistsForPassport(
  db: Db,
  passportCountryCode: string,
  visaKind = DEFAULT_VISA_KIND,
) {
  const rows = await db.visaChecklist.findMany({
    where: { passportCountryCode, visaKind, destinationCode: { not: null } },
    include: { destination: true, items: { select: { id: true, required: true } } },
    orderBy: { destination: { nameEn: 'asc' } },
  });
  return rows.flatMap((r) =>
    r.destination && r.destinationCode
      ? [{ ...r, destination: r.destination, destinationCode: r.destinationCode }]
      : [],
  );
}

export async function getChecklist(
  db: Db,
  passportCountryCode: string,
  destinationCode: string,
  visaKind = DEFAULT_VISA_KIND,
) {
  const c = await db.visaChecklist.findFirst({
    where: { passportCountryCode, destinationCode, visaKind },
    include: withItems,
  });
  return c?.destination && c.destinationCode
    ? { ...c, destination: c.destination, destinationCode: c.destinationCode }
    : null;
}

/** The shared list of a group (e.g. Schengen documents), or null. */
export function getGroupChecklist(
  db: Db,
  passportCountryCode: string,
  groupCode: string,
  visaKind = DEFAULT_VISA_KIND,
) {
  return db.visaChecklist.findFirst({
    where: { passportCountryCode, groupCode, visaKind },
    include: withItems,
  });
}

/** Ids of the items this user ticked (optionally limited to one checklist). */
export async function checkedItemIds(db: Db, userId: string, checklistId?: string) {
  const rows = await db.checklistProgress.findMany({
    where: { userId, ...(checklistId ? { item: { checklistId } } : {}) },
    select: { itemId: true },
  });
  return rows.map((r) => r.itemId);
}

/** Tick or untick an item. Returns false when the item doesn't exist. */
export async function setItemChecked(db: Db, userId: string, itemId: string, checked: boolean) {
  const item = await db.checklistItem.findUnique({ where: { id: itemId }, select: { id: true } });
  if (!item) return false;
  if (checked) {
    await db.checklistProgress.upsert({
      where: { userId_itemId: { userId, itemId } },
      create: { userId, itemId },
      update: {},
    });
  } else {
    await db.checklistProgress.deleteMany({ where: { userId, itemId } });
  }
  return true;
}

export async function resetProgress(db: Db, userId: string, checklistId: string) {
  await db.checklistProgress.deleteMany({ where: { userId, item: { checklistId } } });
}

// ---------- Admin ----------

/** Oldest verification first, so what needs review is on top. */
export function adminListChecklists(db: Db) {
  return db.visaChecklist.findMany({
    include: {
      destination: true,
      group: { select: { code: true, name: true } },
      passportCountry: true,
      _count: { select: { items: true } },
    },
    orderBy: [{ lastVerifiedAt: 'asc' }, { destinationCode: 'asc' }],
  });
}

export function getChecklistById(db: Db, id: string) {
  return db.visaChecklist.findUnique({ where: { id }, include: withItems });
}

/**
 * Create or replace a checklist. Items that keep their id are updated in place so users' ticks
 * survive edits; items removed by the admin are deleted (their ticks go with them).
 */
export async function saveChecklist(db: Db, input: ChecklistInput, id?: string) {
  const data = {
    passportCountryCode: input.passportCountryCode,
    destinationCode: input.destinationCode,
    groupCode: input.groupCode,
    visaKind: input.visaKind,
    intro: jsonOrNull(input.intro),
    sourceUrl: input.sourceUrl,
    appointmentUrl: input.appointmentUrl,
    appointmentProvider: input.appointmentProvider,
    waitlistInfo: jsonOrNull(input.waitlistInfo),
    lastVerifiedAt: input.lastVerifiedAt,
    verifiedBy: input.verifiedBy,
  };
  try {
    return await db.$transaction(async (tx) => {
      const checklist = id
        ? await tx.visaChecklist.update({ where: { id }, data })
        : await tx.visaChecklist.create({ data });
      const existing = new Set(
        (
          await tx.checklistItem.findMany({
            where: { checklistId: checklist.id },
            select: { id: true },
          })
        ).map((i) => i.id),
      );
      const kept = new Set<string>();
      for (const [order, item] of input.items.entries()) {
        const fields = {
          order,
          label: json(item.label),
          description: jsonOrNull(item.description),
          required: item.required,
        };
        if (item.id && existing.has(item.id) && !kept.has(item.id)) {
          kept.add(item.id);
          await tx.checklistItem.update({ where: { id: item.id }, data: fields });
        } else {
          await tx.checklistItem.create({ data: { ...fields, checklistId: checklist.id } });
        }
      }
      const removed = [...existing].filter((i) => !kept.has(i));
      if (removed.length) await tx.checklistItem.deleteMany({ where: { id: { in: removed } } });
      return checklist;
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') throw new DuplicateChecklistError();
    throw error;
  }
}

export async function markChecklistVerified(
  db: Db,
  id: string,
  verifiedBy: string,
  now = new Date(),
) {
  await db.visaChecklist.update({ where: { id }, data: { lastVerifiedAt: now, verifiedBy } });
}

export async function deleteChecklist(db: Db, id: string) {
  await db.visaChecklist.deleteMany({ where: { id } });
}

export async function checklistStats(db: Db, now = new Date()) {
  const [total, stale] = await Promise.all([
    db.visaChecklist.count(),
    db.visaChecklist.count({ where: { lastVerifiedAt: { lt: staleCutoff(now) } } }),
  ]);
  return { total, stale };
}
