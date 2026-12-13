import { shouldAutoHide, type AdminReportAction, type ReportInput } from '@travelapp/core/buddy';
import type { PrismaClient, ReportStatus } from '../generated/prisma/client';

type Db = PrismaClient;
type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];

export class ModerationError extends Error {
  constructor(readonly code: 'self' | 'notFound' | 'resolved') {
    super(`Moderation refused: ${code}`);
  }
}

// ---------- Blocks ----------

/** Ids of members this user blocked or was blocked by: they don't see each other. */
export async function blockedEitherWay(db: Db | Tx, userId: string): Promise<Set<string>> {
  const rows = await db.memberBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
}

export async function isBlockedEitherWay(db: Db | Tx, a: string, b: string) {
  const n = await db.memberBlock.count({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
  });
  return n > 0;
}

/**
 * Blocks a member and quietly ends what is open between the two: requests to each other's plans
 * are closed without notifications, so the blocked member isn't told.
 */
export async function blockMember(db: Db, blockerId: string, blockedId: string, now = new Date()) {
  if (blockerId === blockedId) throw new ModerationError('self');
  await db.$transaction(async (tx) => {
    await tx.memberBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      create: { blockerId, blockedId },
      update: {},
    });
    const silent = { decidedAt: now, ownerNotifiedAt: now, requesterNotifiedAt: now };
    const between = await tx.joinRequest.findMany({
      where: {
        status: { in: ['pending', 'accepted'] },
        OR: [
          { requesterId: blockedId, plan: { ownerId: blockerId } },
          { requesterId: blockerId, plan: { ownerId: blockedId } },
        ],
      },
      include: { plan: { select: { id: true, status: true } } },
    });
    for (const r of between) {
      await tx.joinRequest.update({
        where: { id: r.id },
        data: { status: r.requesterId === blockerId ? 'cancelled' : 'declined', ...silent },
      });
      // A freed spot opens a full plan again.
      if (r.status === 'accepted' && r.plan.status === 'full')
        await tx.tripPlan.update({ where: { id: r.plan.id }, data: { status: 'open' } });
    }
  });
}

export function unblockMember(db: Db, blockerId: string, blockedId: string) {
  return db.memberBlock.deleteMany({ where: { blockerId, blockedId } });
}

export function myBlocks(db: Db, blockerId: string) {
  return db.memberBlock.findMany({
    where: { blockerId },
    orderBy: { createdAt: 'desc' },
    include: { blocked: { select: { id: true, displayName: true } } },
  });
}

// ---------- Reports ----------

/**
 * Files a report (once per reporter, member and plan while it's open) and, if asked, blocks.
 * A plan reported by enough different members is hidden until an admin reviews it.
 */
export async function createReport(
  db: Db,
  reporterId: string,
  target: { userId: string; planId: string | null },
  input: ReportInput,
  now = new Date(),
) {
  if (reporterId === target.userId) throw new ModerationError('self');
  const exists = await db.user.findUnique({ where: { id: target.userId }, select: { id: true } });
  if (!exists) throw new ModerationError('notFound');
  // The plan gives context: either the target owns it, or the target asked to join the reporter's
  // plan. Only reports about the plan itself are kept on it (and count towards hiding it).
  let planId: string | null = null;
  if (target.planId) {
    const plan = await db.tripPlan.findUnique({
      where: { id: target.planId },
      include: { requests: { where: { requesterId: target.userId }, select: { id: true } } },
    });
    if (plan?.ownerId === target.userId) planId = plan.id;
    else if (!plan || plan.ownerId !== reporterId || plan.requests.length === 0)
      throw new ModerationError('notFound');
  }
  const report = await db.$transaction(async (tx) => {
    const open = await tx.memberReport.findFirst({
      where: {
        reporterId,
        targetUserId: target.userId,
        planId,
        status: 'open',
      },
    });
    if (open) return open;
    const created = await tx.memberReport.create({
      data: {
        reporterId,
        targetUserId: target.userId,
        planId,
        reason: input.reason,
        details: input.details,
      },
    });
    if (planId) {
      const reporters = await tx.memberReport.groupBy({
        by: ['reporterId'],
        where: { planId, status: 'open' },
      });
      if (shouldAutoHide(reporters.length))
        await tx.tripPlan.updateMany({
          where: { id: planId, hiddenAt: null },
          data: { hiddenAt: now, hiddenReason: 'auto' },
        });
    }
    return created;
  });
  if (input.block) await blockMember(db, reporterId, target.userId, now);
  return report;
}

// ---------- Suspension ----------

export async function isSuspended(db: Db | Tx, userId: string) {
  return (await db.buddySuspension.count({ where: { userId } })) > 0;
}

/** Suspends a member: their plans drop out of lists and their waiting requests are withdrawn. */
export async function suspendMember(db: Db | Tx, userId: string, reason: string, now = new Date()) {
  await db.buddySuspension.upsert({
    where: { userId },
    create: { userId, reason },
    update: { reason },
  });
  await db.joinRequest.updateMany({
    where: { requesterId: userId, status: 'pending' },
    data: { status: 'cancelled', ownerNotifiedAt: now },
  });
}

export function liftSuspension(db: Db, userId: string) {
  return db.buddySuspension.deleteMany({ where: { userId } });
}

// ---------- Admin ----------

export const REPORT_PAGE_SIZE = 25;

export async function adminListReports(db: Db, status: ReportStatus = 'open', page = 1) {
  const where = { status };
  const [items, total] = await Promise.all([
    db.memberReport.findMany({
      where,
      orderBy: { createdAt: status === 'open' ? 'asc' : 'desc' },
      skip: (Math.max(1, page) - 1) * REPORT_PAGE_SIZE,
      take: REPORT_PAGE_SIZE,
      include: {
        reporter: { select: { displayName: true } },
        target: { select: { displayName: true, buddySuspension: true } },
        plan: { select: { destinationCode: true, hiddenAt: true } },
      },
    }),
    db.memberReport.count({ where }),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / REPORT_PAGE_SIZE)) };
}

export async function adminReportCounts(db: Db) {
  const rows = await db.memberReport.groupBy({ by: ['status'], _count: { _all: true } });
  const counts = { open: 0, dismissed: 0, actioned: 0 };
  for (const r of rows) counts[r.status] = r._count._all;
  return counts;
}

export function adminGetReport(db: Db, id: string) {
  const person = {
    select: {
      id: true,
      displayName: true,
      email: true,
      createdAt: true,
      buddySuspension: true,
      _count: { select: { reportsAbout: true } },
    },
  } as const;
  return db.memberReport.findUnique({
    where: { id },
    include: {
      reporter: person,
      target: person,
      plan: { include: { _count: { select: { reports: true } } } },
    },
  });
}

/** Resolves an open report; the chosen action is applied in the same transaction. */
export async function adminResolveReport(
  db: Db,
  id: string,
  action: AdminReportAction,
  note: string,
  now = new Date(),
) {
  await db.$transaction(async (tx) => {
    const r = await tx.memberReport.findUnique({ where: { id } });
    if (!r) throw new ModerationError('notFound');
    if (r.status !== 'open') throw new ModerationError('resolved');
    if (action === 'hide_plan') {
      if (!r.planId) throw new ModerationError('notFound');
      await tx.tripPlan.update({
        where: { id: r.planId },
        data: { hiddenAt: now, hiddenReason: 'admin' },
      });
    }
    if (action === 'suspend') await suspendMember(tx, r.targetUserId, note, now);
    await tx.memberReport.update({
      where: { id },
      data: {
        status: action === 'dismiss' ? 'dismissed' : 'actioned',
        resolvedAt: now,
        resolutionNote: note,
      },
    });
  });
}

export function adminUnhidePlan(db: Db, planId: string) {
  return db.tripPlan.update({
    where: { id: planId },
    data: { hiddenAt: null, hiddenReason: null },
  });
}
