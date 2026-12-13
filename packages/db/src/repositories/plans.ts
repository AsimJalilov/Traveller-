import {
  MAX_OPEN_PLANS,
  MAX_PENDING_REQUESTS,
  canRequestJoin,
  type TripPlanInput,
} from '@travelapp/core/buddy';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { fieldCipher } from '../crypto';

type Db = PrismaClient;

export class PlanLimitError extends Error {
  constructor() {
    super(`At most ${MAX_OPEN_PLANS} open plans`);
  }
}

export type JoinErrorCode = 'own' | 'closed' | 'past' | 'already' | 'limit' | 'notFound' | 'full';
export class JoinError extends Error {
  constructor(readonly code: JoinErrorCode) {
    super(`Join request refused: ${code}`);
  }
}

const dayStart = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Open, not over, not hidden by moderation, owner not suspended. */
const listable = (now: Date): Prisma.TripPlanWhereInput => ({
  status: 'open',
  endDate: { gte: dayStart(now) },
  hiddenAt: null,
  owner: { buddySuspension: null },
});

/** Public face of a member on plans: chosen name and how long they've been here. Nothing else. */
const publicUser = { select: { id: true, displayName: true, createdAt: true } } as const;

export async function createPlan(db: Db, ownerId: string, input: TripPlanInput, now = new Date()) {
  const open = await db.tripPlan.count({
    where: { ownerId, status: { in: ['open', 'full'] }, endDate: { gte: dayStart(now) } },
  });
  if (open >= MAX_OPEN_PLANS) throw new PlanLimitError();
  return db.tripPlan.create({ data: { ...input, ownerId } });
}

export interface PlanFilter {
  /** Members this viewer blocked or was blocked by: their plans are left out. */
  hideOwners?: Iterable<string>;
  destination?: string;
  /** YYYY-MM: plans overlapping that month. */
  month?: string;
  page?: number;
}

export const PLAN_PAGE_SIZE = 20;

export async function listPlans(db: Db, f: PlanFilter = {}, now = new Date()) {
  const hide = [...(f.hideOwners ?? [])];
  const where: Prisma.TripPlanWhereInput = {
    ...listable(now),
    ...(hide.length ? { ownerId: { notIn: hide } } : {}),
    ...(f.destination ? { destinationCode: f.destination } : {}),
  };
  if (f.month && /^\d{4}-\d{2}$/.test(f.month)) {
    const [y, m] = f.month.split('-').map(Number) as [number, number];
    where.startDate = { lt: new Date(Date.UTC(y, m, 1)) };
    where.endDate = { gte: new Date(Math.max(Date.UTC(y, m - 1, 1), dayStart(now).getTime())) };
  }
  const page = Math.max(1, f.page ?? 1);
  const [items, total] = await Promise.all([
    db.tripPlan.findMany({
      where,
      orderBy: [{ startDate: 'asc' }, { createdAt: 'desc' }],
      skip: (page - 1) * PLAN_PAGE_SIZE,
      take: PLAN_PAGE_SIZE,
      include: {
        owner: publicUser,
        _count: { select: { requests: { where: { status: 'accepted' } } } },
      },
    }),
    db.tripPlan.count({ where }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PLAN_PAGE_SIZE)) };
}

/** Destinations that currently have open plans (for the filter). */
export async function planDestinations(db: Db, now = new Date()) {
  const rows = await db.tripPlan.groupBy({
    by: ['destinationCode'],
    where: listable(now),
    _count: { _all: true },
  });
  return rows.map((r) => ({ code: r.destinationCode, count: r._count._all }));
}

export function getPlan(db: Db, id: string) {
  return db.tripPlan.findUnique({
    where: { id },
    include: {
      owner: { select: { ...publicUser.select, buddySuspension: { select: { userId: true } } } },
      requests: { orderBy: { createdAt: 'asc' }, include: { requester: publicUser } },
    },
  });
}

export function myPlans(db: Db, ownerId: string) {
  return db.tripPlan.findMany({
    where: { ownerId },
    orderBy: { startDate: 'desc' },
    include: { requests: { select: { status: true } } },
  });
}

export function myRequests(db: Db, requesterId: string) {
  return db.joinRequest.findMany({
    where: { requesterId },
    orderBy: { createdAt: 'desc' },
    include: { plan: { include: { owner: publicUser } } },
  });
}

export async function requestToJoin(
  db: Db,
  planId: string,
  requesterId: string,
  message: string,
  now = new Date(),
) {
  return db.$transaction(async (tx) => {
    const plan = await tx.tripPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new JoinError('notFound');
    const existing = await tx.joinRequest.findUnique({
      where: { planId_requesterId: { planId, requesterId } },
    });
    // Hidden, suspended or blocked: answer as if the plan weren't there.
    if (
      plan.hiddenAt ||
      (await tx.buddySuspension.count({ where: { userId: plan.ownerId } })) > 0 ||
      (await tx.memberBlock.count({
        where: {
          OR: [
            { blockerId: requesterId, blockedId: plan.ownerId },
            { blockerId: plan.ownerId, blockedId: requesterId },
          ],
        },
      })) > 0
    )
      throw new JoinError('notFound');
    const verdict = canRequestJoin(plan, requesterId, existing?.status ?? null, now);
    if (verdict !== 'ok') throw new JoinError(verdict);
    const pending = await tx.joinRequest.count({ where: { requesterId, status: 'pending' } });
    if (pending >= MAX_PENDING_REQUESTS) throw new JoinError('limit');
    return tx.joinRequest.create({ data: { planId, requesterId, message } });
  });
}

/** Owner accepts or declines a pending request. A plan becomes "full" when all spots are taken. */
export async function decideRequest(
  db: Db,
  ownerId: string,
  requestId: string,
  accept: boolean,
  now = new Date(),
) {
  return db.$transaction(async (tx) => {
    const req = await tx.joinRequest.findUnique({
      where: { id: requestId },
      include: { plan: true },
    });
    if (!req || req.plan.ownerId !== ownerId) throw new JoinError('notFound');
    if (req.status !== 'pending') throw new JoinError('already');
    if (accept && (await tx.buddySuspension.count({ where: { userId: req.requesterId } })) > 0)
      throw new JoinError('notFound');
    if (accept) {
      if (req.plan.status !== 'open') throw new JoinError('closed');
      const accepted = await tx.joinRequest.count({
        where: { planId: req.planId, status: 'accepted' },
      });
      if (accepted >= req.plan.spots) throw new JoinError('full');
      if (accepted + 1 >= req.plan.spots)
        await tx.tripPlan.update({ where: { id: req.planId }, data: { status: 'full' } });
    }
    const r = await tx.joinRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: { status: accept ? 'accepted' : 'declined', decidedAt: now },
    });
    if (r.count !== 1) throw new JoinError('already');
    return req.planId;
  });
}

/** The requester withdraws. If they had a spot, the plan opens again. */
export async function cancelRequest(db: Db, requesterId: string, requestId: string) {
  return db.$transaction(async (tx) => {
    const req = await tx.joinRequest.findUnique({
      where: { id: requestId },
      include: { plan: true },
    });
    if (!req || req.requesterId !== requesterId) throw new JoinError('notFound');
    if (req.status !== 'pending' && req.status !== 'accepted') throw new JoinError('already');
    await tx.joinRequest.update({
      where: { id: requestId },
      // The owner hasn't been told yet? Then there is nothing to tell.
      data: { status: 'cancelled', ownerNotifiedAt: req.ownerNotifiedAt ?? new Date() },
    });
    if (req.status === 'accepted' && req.plan.status === 'full')
      await tx.tripPlan.update({ where: { id: req.planId }, data: { status: 'open' } });
    return req.planId;
  });
}

/** Owner closes the plan; pending requests are declined (and those people are told). */
export async function closePlan(db: Db, ownerId: string, planId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const r = await tx.tripPlan.updateMany({
      where: { id: planId, ownerId, status: { in: ['open', 'full'] } },
      data: { status: 'closed' },
    });
    if (r.count !== 1) throw new JoinError('notFound');
    await tx.joinRequest.updateMany({
      where: { planId, status: 'pending' },
      data: { status: 'declined', decidedAt: now },
    });
  });
}

/** Name, email and verified phone — only for the people a request was accepted between. */
export async function contactCard(db: Db, userId: string) {
  const u = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true, email: true, verifiedPhone: { select: { phone: true } } },
  });
  return {
    displayName: u.displayName,
    email: u.email,
    phone: u.verifiedPhone ? fieldCipher().decrypt(u.verifiedPhone.phone) : null,
  };
}

// ---------- Notifications (worker) ----------

const notifyUser = { include: { pushSubscriptions: true } } as const;

/** New requests the owner hasn't been told about. */
export function requestsToAnnounce(db: Db, take = 100) {
  return db.joinRequest.findMany({
    where: { ownerNotifiedAt: null },
    orderBy: { createdAt: 'asc' },
    take,
    include: { requester: publicUser, plan: { include: { owner: notifyUser } } },
  });
}

/** Decisions the requester hasn't been told about. */
export function decisionsToAnnounce(db: Db, take = 100) {
  return db.joinRequest.findMany({
    where: { requesterNotifiedAt: null, status: { in: ['accepted', 'declined'] } },
    orderBy: { decidedAt: 'asc' },
    take,
    include: { requester: notifyUser, plan: { include: { owner: publicUser } } },
  });
}

// updateMany: the request may be gone by now (account deleted) — that's fine, not an error.
export function markOwnerNotified(db: Db, id: string, now = new Date()) {
  return db.joinRequest.updateMany({ where: { id }, data: { ownerNotifiedAt: now } });
}

export function markRequesterNotified(db: Db, id: string, now = new Date()) {
  return db.joinRequest.updateMany({ where: { id }, data: { requesterNotifiedAt: now } });
}
