import { decryptChatId, decryptPushTargets } from '../crypto';
import {
  MAX_REMINDERS,
  MAX_SLOT_WATCHES,
  isReportVisible,
  nextReminderRun,
  type Channel,
  type PushTarget,
  type ReminderInput,
  type SlotReportInput,
} from '@travelapp/core';
import type { PrismaClient, SlotSource, SlotVote } from '../generated/prisma/client';

type Db = PrismaClient;

export class ReminderLimitError extends Error {
  constructor(readonly limit = MAX_REMINDERS) {
    super(`At most ${limit} reminders`);
  }
}
export class WatchLimitError extends Error {
  constructor() {
    super(`At most ${MAX_SLOT_WATCHES} slot watches`);
  }
}

const userWithPush = { include: { pushSubscriptions: true } } as const;

export function toRecipient(user: {
  email: string | null;
  telegramChatId: string | null;
  pushSubscriptions: PushTarget[];
}) {
  return {
    email: user.email,
    telegramChatId: decryptChatId(user.telegramChatId),
    pushSubscriptions: decryptPushTargets(user.pushSubscriptions),
  };
}

// ---------- Reminders ----------

export async function createReminder(
  db: Db,
  userId: string,
  input: ReminderInput,
  now = new Date(),
  limit = MAX_REMINDERS,
) {
  return db.$transaction(async (tx) => {
    if ((await tx.reminder.count({ where: { userId } })) >= limit)
      throw new ReminderLimitError(limit);
    return tx.reminder.create({
      data: {
        userId,
        passportCountryCode: input.passportCountryCode,
        destinationCode: input.destinationCode,
        daysOfWeek: input.daysOfWeek,
        timeOfDay: input.timeOfDay,
        timezone: input.timezone,
        channels: input.channels,
        nextRunAt: nextReminderRun(input.daysOfWeek, input.timeOfDay, input.timezone, now),
      },
    });
  });
}

export function listReminders(db: Db, userId: string) {
  return db.reminder.findMany({
    where: { userId },
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
  });
}

/** Pause/resume (owner only). Resuming schedules the next run from now. */
export async function setReminderActive(
  db: Db,
  userId: string,
  id: string,
  active: boolean,
  now = new Date(),
) {
  const r = await db.reminder.findFirst({ where: { id, userId } });
  if (!r) return false;
  await db.reminder.update({
    where: { id },
    data: {
      active,
      nextRunAt: active ? nextReminderRun(r.daysOfWeek, r.timeOfDay, r.timezone, now) : null,
    },
  });
  return true;
}

export async function deleteReminder(db: Db, userId: string, id: string) {
  const { count } = await db.reminder.deleteMany({ where: { id, userId } });
  return count > 0;
}

export function dueReminders(db: Db, now = new Date(), take = 200) {
  return db.reminder.findMany({
    where: { active: true, nextRunAt: { lte: now } },
    include: { user: userWithPush },
    orderBy: { nextRunAt: 'asc' },
    take,
  });
}

/** Records a run and schedules the next one (from `now`, so missed runs are not replayed). */
export async function markReminderRun(
  db: Db,
  r: { id: string; daysOfWeek: number[]; timeOfDay: string; timezone: string },
  sent: boolean,
  now = new Date(),
) {
  await db.reminder.update({
    where: { id: r.id },
    data: {
      ...(sent ? { lastSentAt: now } : {}),
      nextRunAt: nextReminderRun(r.daysOfWeek, r.timeOfDay, r.timezone, now),
    },
  });
}

// ---------- Slot watches ----------

export function getWatch(db: Db, userId: string, passport: string, destination: string) {
  return db.slotWatch.findUnique({
    where: {
      userId_passportCountryCode_destinationCode: {
        userId,
        passportCountryCode: passport,
        destinationCode: destination,
      },
    },
  });
}

export function listWatches(db: Db, userId: string) {
  return db.slotWatch.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
}

export async function setWatch(
  db: Db,
  userId: string,
  passport: string,
  destination: string,
  channels: Channel[],
) {
  return db.$transaction(async (tx) => {
    const key = {
      userId_passportCountryCode_destinationCode: {
        userId,
        passportCountryCode: passport,
        destinationCode: destination,
      },
    };
    const existing = await tx.slotWatch.findUnique({ where: key });
    if (existing) return tx.slotWatch.update({ where: key, data: { channels } });
    if ((await tx.slotWatch.count({ where: { userId } })) >= MAX_SLOT_WATCHES)
      throw new WatchLimitError();
    return tx.slotWatch.create({
      data: { userId, passportCountryCode: passport, destinationCode: destination, channels },
    });
  });
}

export async function removeWatch(db: Db, userId: string, passport: string, destination: string) {
  await db.slotWatch.deleteMany({
    where: { userId, passportCountryCode: passport, destinationCode: destination },
  });
}

export function watchersFor(
  db: Db,
  passport: string,
  destination: string,
  excludeUserId: string | null,
) {
  return db.slotWatch.findMany({
    where: {
      passportCountryCode: passport,
      destinationCode: destination,
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
      user: { deletedAt: null },
    },
    include: { user: userWithPush },
  });
}

export async function markWatcherNotified(db: Db, id: string, at = new Date()) {
  await db.slotWatch.update({ where: { id }, data: { lastNotifiedAt: at } });
}

// ---------- Slot reports ----------

export function recentReportsBy(db: Db, userId: string, now = new Date()) {
  return db.slotReport.findMany({
    where: { reporterId: userId, createdAt: { gt: new Date(now.getTime() - 86_400_000) } },
    select: { destinationCode: true, createdAt: true },
  });
}

export function createReport(
  db: Db,
  reporterId: string | null,
  input: SlotReportInput,
  source: SlotSource = 'user',
) {
  return db.slotReport.create({
    data: {
      reporterId,
      source,
      passportCountryCode: input.passportCountryCode,
      destinationCode: input.destinationCode,
      slotDate: new Date(`${input.slotDate}T00:00:00Z`),
      slotTime: input.slotTime,
      centre: input.centre,
    },
  });
}

/** Fresh, not-rejected reports for one passport + destination, soonest slot first. */
export async function visibleReports(
  db: Db,
  passport: string,
  destination: string,
  now = new Date(),
) {
  const rows = await db.slotReport.findMany({
    where: {
      passportCountryCode: passport,
      destinationCode: destination,
      createdAt: { gt: new Date(now.getTime() - 72 * 3_600_000) },
    },
    orderBy: [{ slotDate: 'asc' }, { slotTime: 'asc' }],
    take: 50,
  });
  return rows.filter((r) => isReportVisible(r, now));
}

export async function myVotes(db: Db, userId: string, reportIds: string[]) {
  if (reportIds.length === 0) return {};
  const votes = await db.slotReportVote.findMany({
    where: { userId, reportId: { in: reportIds } },
  });
  return Object.fromEntries(votes.map((v) => [v.reportId, v.vote])) as Record<string, SlotVote>;
}

/** One vote per user per report (changeable); reporters can't vote on their own report. */
export async function voteOnReport(db: Db, userId: string, reportId: string, vote: SlotVote) {
  return db.$transaction(async (tx) => {
    const report = await tx.slotReport.findUnique({ where: { id: reportId } });
    if (!report || report.reporterId === userId) return false;
    await tx.slotReportVote.upsert({
      where: { reportId_userId: { reportId, userId } },
      create: { reportId, userId, vote },
      update: { vote },
    });
    const [confirmCount, goneCount] = await Promise.all([
      tx.slotReportVote.count({ where: { reportId, vote: 'confirm' } }),
      tx.slotReportVote.count({ where: { reportId, vote: 'gone' } }),
    ]);
    await tx.slotReport.update({ where: { id: reportId }, data: { confirmCount, goneCount } });
    return true;
  });
}

export function pendingReports(db: Db, take = 50) {
  return db.slotReport.findMany({
    where: { notifiedAt: null },
    orderBy: { createdAt: 'asc' },
    take,
  });
}

export async function markReportNotified(db: Db, id: string, at = new Date()) {
  await db.slotReport.update({ where: { id }, data: { notifiedAt: at } });
}

/** Has an identical slot (same day/time/centre) already been stored recently? Used for official feeds. */
export async function reportExists(
  db: Db,
  r: {
    passportCountryCode: string;
    destinationCode: string;
    slotDate: string;
    slotTime: string | null;
  },
  since: Date,
) {
  return (
    (await db.slotReport.count({
      where: {
        passportCountryCode: r.passportCountryCode,
        destinationCode: r.destinationCode,
        slotDate: new Date(`${r.slotDate}T00:00:00Z`),
        slotTime: r.slotTime,
        createdAt: { gt: since },
      },
    })) > 0
  );
}
