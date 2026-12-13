import {
  canChat,
  canRate,
  summarizeRatings,
  type RatingInput,
  type RatingSummary,
} from '@travelapp/core/buddy';
import type { PrismaClient } from '../generated/prisma/client';
import { fieldCipher } from '../crypto';

type Db = PrismaClient;

export class ChatError extends Error {
  constructor(
    readonly code: 'notFound' | 'closed' | 'notMember' | 'tooEarly' | 'tooLate' | 'already',
  ) {
    super(`Chat/rating refused: ${code}`);
  }
}

const publicUser = { select: { id: true, displayName: true, createdAt: true } } as const;
const MESSAGE_PAGE = 200;

/** The conversation for one accepted request, as the viewer may see it (or null). */
export async function conversation(db: Db, requestId: string, viewerId: string) {
  const req = await db.joinRequest.findUnique({
    where: { id: requestId },
    include: {
      plan: { include: { owner: publicUser } },
      requester: publicUser,
      messages: { orderBy: { createdAt: 'desc' }, take: MESSAGE_PAGE },
    },
  });
  if (!req) return null;
  const [blocks, suspended] = await Promise.all([
    db.memberBlock.count({
      where: {
        OR: [
          { blockerId: req.plan.ownerId, blockedId: req.requesterId },
          { blockerId: req.requesterId, blockedId: req.plan.ownerId },
        ],
      },
    }),
    db.buddySuspension.count({ where: { userId: { in: [req.plan.ownerId, req.requesterId] } } }),
  ]);
  const access = canChat({
    viewerId,
    ownerId: req.plan.ownerId,
    requesterId: req.requesterId,
    status: req.status,
    blocked: blocks > 0,
    suspended: suspended > 0,
  });
  if (access === 'none') return null;
  const cipher = fieldCipher();
  const other = viewerId === req.plan.ownerId ? req.requester : req.plan.owner;
  return {
    access,
    request: req,
    plan: req.plan,
    other,
    messages: req.messages.reverse().map((m) => ({
      id: m.id,
      mine: m.senderId === viewerId,
      body: cipher.decrypt(m.body),
      createdAt: m.createdAt,
    })),
  };
}

export async function sendMessage(
  db: Db,
  requestId: string,
  senderId: string,
  body: string,
  now = new Date(),
) {
  const c = await conversation(db, requestId, senderId);
  if (!c) throw new ChatError('notFound');
  if (c.access !== 'open') throw new ChatError('closed');
  await db.$transaction([
    db.chatMessage.create({
      data: { requestId, senderId, body: fieldCipher().encrypt(body), createdAt: now },
    }),
    // Sending means you've read everything before it.
    db.chatRead.upsert({
      where: { requestId_userId: { requestId, userId: senderId } },
      create: { requestId, userId: senderId, readAt: now },
      update: { readAt: now },
    }),
  ]);
}

export function markRead(db: Db, requestId: string, userId: string, now = new Date()) {
  return db.chatRead.upsert({
    where: { requestId_userId: { requestId, userId } },
    create: { requestId, userId, readAt: now },
    update: { readAt: now },
  });
}

/** Conversations the user is part of, with the other person and an unread count. */
export async function myConversations(db: Db, userId: string) {
  const reqs = await db.joinRequest.findMany({
    where: {
      status: { in: ['accepted', 'cancelled'] },
      messages: { some: {} },
      OR: [{ requesterId: userId }, { plan: { ownerId: userId } }],
    },
    include: {
      plan: { include: { owner: publicUser } },
      requester: publicUser,
      reads: { where: { userId } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
    },
  });
  const out = await Promise.all(
    reqs.map(async (r) => {
      const readAt = r.reads[0]?.readAt ?? new Date(0);
      const unread = await db.chatMessage.count({
        where: { requestId: r.id, senderId: { not: userId }, createdAt: { gt: readAt } },
      });
      return {
        requestId: r.id,
        plan: r.plan,
        other: r.plan.ownerId === userId ? r.requester : r.plan.owner,
        lastAt: r.messages[0]?.createdAt ?? r.createdAt,
        unread,
      };
    }),
  );
  return out.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
}

/**
 * Unread messages to announce: the recipient hasn't read them, they're at least `quietMs` old
 * (so a quick back-and-forth sends one notice) and we haven't told them since they arrived.
 */
export async function chatsToNotify(db: Db, now = new Date(), quietMs = 2 * 60_000) {
  const cutoff = new Date(now.getTime() - quietMs);
  const msgs = await db.chatMessage.findMany({
    where: { createdAt: { lte: cutoff, gte: new Date(now.getTime() - 7 * 86_400_000) } },
    orderBy: { createdAt: 'desc' },
    distinct: ['requestId'],
    include: {
      request: {
        include: {
          plan: { select: { id: true, ownerId: true, destinationCode: true } },
          reads: true,
        },
      },
      sender: { select: { displayName: true } },
    },
    take: 500,
  });
  const due: Array<{
    requestId: string;
    recipientId: string;
    senderName: string;
    planId: string;
    destinationCode: string;
  }> = [];
  for (const m of msgs) {
    const r = m.request;
    if (r.status !== 'accepted') continue;
    const recipientId = m.senderId === r.plan.ownerId ? r.requesterId : r.plan.ownerId;
    const read = r.reads.find((x) => x.userId === recipientId);
    if (read?.readAt && read.readAt >= m.createdAt) continue;
    if (read?.notifiedAt && read.notifiedAt >= m.createdAt) continue;
    due.push({
      requestId: r.id,
      recipientId,
      senderName: m.sender.displayName ?? '',
      planId: r.plan.id,
      destinationCode: r.plan.destinationCode,
    });
  }
  return due;
}

export function markChatNotified(db: Db, requestId: string, userId: string, now = new Date()) {
  return db.chatRead.upsert({
    where: { requestId_userId: { requestId, userId } },
    create: { requestId, userId, notifiedAt: now },
    update: { notifiedAt: now },
  });
}

// ---------- Ratings ----------

export async function rateMember(
  db: Db,
  planId: string,
  raterId: string,
  rateeId: string,
  input: RatingInput,
  now = new Date(),
) {
  const plan = await db.tripPlan.findUnique({ where: { id: planId } });
  if (!plan) throw new ChatError('notFound');
  const requesterId = raterId === plan.ownerId ? rateeId : raterId;
  const req = await db.joinRequest.findUnique({
    where: { planId_requesterId: { planId, requesterId } },
  });
  const verdict = canRate(
    {
      raterId,
      rateeId,
      ownerId: plan.ownerId,
      requesterId,
      status: req?.status ?? 'declined',
      endDate: plan.endDate,
    },
    now,
  );
  if (verdict !== 'ok') throw new ChatError(verdict);
  try {
    return await db.memberRating.create({
      data: { planId, raterId, rateeId, stars: input.stars, comment: input.comment },
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') throw new ChatError('already');
    throw e;
  }
}

/** Average and count per member, for badges next to names. */
export async function ratingSummaries(
  db: Db,
  userIds: readonly string[],
): Promise<Map<string, RatingSummary>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.memberRating.findMany({
    where: { rateeId: { in: [...new Set(userIds)] } },
    select: { rateeId: true, stars: true },
  });
  const by = new Map<string, number[]>();
  for (const r of rows) by.set(r.rateeId, [...(by.get(r.rateeId) ?? []), r.stars]);
  const out = new Map<string, RatingSummary>();
  for (const [id, stars] of by) {
    const s = summarizeRatings(stars);
    if (s) out.set(id, s);
  }
  return out;
}

export async function memberProfile(db: Db, userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      displayName: true,
      createdAt: true,
      buddySuspension: { select: { userId: true } },
      identity: { select: { status: true } },
      ratingsReceived: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          stars: true,
          comment: true,
          createdAt: true,
          rater: { select: { displayName: true } },
          plan: { select: { destinationCode: true } },
        },
      },
      _count: { select: { tripPlans: true } },
    },
  });
  if (!user) return null;
  const all = await db.memberRating.findMany({
    where: { rateeId: userId },
    select: { stars: true },
  });
  return { ...user, summary: summarizeRatings(all.map((r) => r.stars)) };
}

/** Ratings this person has given on one plan (to know which forms to show). */
export function ratingsGivenOnPlan(db: Db, planId: string, raterId: string) {
  return db.memberRating.findMany({ where: { planId, raterId }, select: { rateeId: true } });
}
