import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_REMINDERS } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/reminders';

const hasDb = !!process.env.DATABASE_URL;
// KZ → DE: not used by seed data, so the test owns these rows.
const P = 'KZ';
const D = 'DE';

describe.skipIf(!hasDb)('reminder & slot repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  const mk = async (tag: string) => {
    const u = await db.user.create({ data: { email: `rem-${tag}-${Date.now()}@example.test` } });
    users.push(u.id);
    return u.id;
  };
  let a = '';
  let b = '';
  let c = '';
  beforeAll(async () => {
    [a, b, c] = [await mk('a'), await mk('b'), await mk('c')];
  });
  afterAll(async () => {
    await db.slotReport.deleteMany({ where: { passportCountryCode: P } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const input = {
    passportCountryCode: P,
    destinationCode: D,
    daysOfWeek: [1],
    timeOfDay: '09:00',
    timezone: 'Asia/Baku' as const,
    channels: ['email' as const],
  };
  const monday8 = new Date('2027-01-04T04:00:00Z');

  it('schedules, becomes due, re-schedules, pauses and enforces the limit', async () => {
    const r = await repo.createReminder(db, a, input, monday8);
    expect(r.nextRunAt?.toISOString()).toBe('2027-01-04T05:00:00.000Z');
    const later = new Date('2027-01-04T05:01:00Z');
    expect((await repo.dueReminders(db, later)).map((x) => x.id)).toContain(r.id);
    await repo.markReminderRun(db, r, true, later);
    const after = await db.reminder.findUniqueOrThrow({ where: { id: r.id } });
    expect(after.nextRunAt?.toISOString()).toBe('2027-01-11T05:00:00.000Z');
    expect(after.lastSentAt?.toISOString()).toBe(later.toISOString());

    expect(await repo.setReminderActive(db, b, r.id, false)).toBe(false); // not owner
    await repo.setReminderActive(db, a, r.id, false);
    expect((await db.reminder.findUniqueOrThrow({ where: { id: r.id } })).nextRunAt).toBeNull();

    for (let i = 1; i < MAX_REMINDERS; i++) await repo.createReminder(db, a, input, monday8);
    await expect(repo.createReminder(db, a, input, monday8)).rejects.toBeInstanceOf(
      repo.ReminderLimitError,
    );
    expect(await repo.deleteReminder(db, b, r.id)).toBe(false);
    expect(await repo.deleteReminder(db, a, r.id)).toBe(true);
  });

  it('fans reports out to other watchers and tracks votes', async () => {
    await repo.setWatch(db, a, P, D, ['email']);
    await repo.setWatch(db, b, P, D, ['telegram', 'email']);
    await repo.setWatch(db, b, P, D, ['email']); // update, not duplicate
    expect(await db.slotWatch.count({ where: { userId: b } })).toBe(1);

    const report = await repo.createReport(db, a, {
      passportCountryCode: P,
      destinationCode: D,
      slotDate: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      slotTime: '10:30',
      centre: 'Baku',
    });
    expect((await repo.pendingReports(db)).map((r) => r.id)).toContain(report.id);
    const watchers = await repo.watchersFor(db, P, D, a);
    expect(watchers.map((w) => w.userId)).toEqual([b]); // reporter excluded
    await repo.markReportNotified(db, report.id);
    expect((await repo.pendingReports(db)).map((r) => r.id)).not.toContain(report.id);

    expect(await repo.voteOnReport(db, a, report.id, 'confirm')).toBe(false); // own report
    await repo.voteOnReport(db, b, report.id, 'gone');
    await repo.voteOnReport(db, c, report.id, 'gone');
    expect((await repo.visibleReports(db, P, D)).map((r) => r.id)).not.toContain(report.id);
    await repo.voteOnReport(db, b, report.id, 'confirm'); // changed vote
    const r2 = await db.slotReport.findUniqueOrThrow({ where: { id: report.id } });
    expect([r2.confirmCount, r2.goneCount]).toEqual([1, 1]);
    expect((await repo.visibleReports(db, P, D)).map((r) => r.id)).toContain(report.id);
    expect(await repo.myVotes(db, b, [report.id])).toEqual({ [report.id]: 'confirm' });
    expect(await repo.recentReportsBy(db, a)).toHaveLength(1);

    // Deleting the reporter keeps the report (anonymised)
    await db.user.delete({ where: { id: a } });
    expect(
      (await db.slotReport.findUniqueOrThrow({ where: { id: report.id } })).reporterId,
    ).toBeNull();
  });
});
