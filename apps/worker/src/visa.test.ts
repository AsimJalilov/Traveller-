import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MockAppointmentAvailabilityProvider,
  type NotificationMessage,
  type Notifier,
  type Recipient,
} from '@travelapp/core';
import { createPrismaClient, reminderRepo } from '@travelapp/db';
import { runDueReminders, runOfficialAvailability, runSlotFanout } from './visa';

const hasDb = !!process.env.DATABASE_URL;
const P = 'KG'; // test-owned passport; checklist for KG→IT created below (KZ→DE belongs to the db tests)
const D = 'IT';

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: { to: string | null; m: NotificationMessage }[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, m });
  }
}

describe.skipIf(!hasDb)('visa worker jobs (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  const mk = async (tag: string, locale: 'az' | 'en' = 'en') => {
    const u = await db.user.create({
      data: { email: `visa-${tag}-${Date.now()}@example.test`, locale },
    });
    users.push(u.id);
    return u;
  };
  const cleanup = async () => {
    await db.slotReport.deleteMany({ where: { passportCountryCode: P } });
    await db.visaChecklist.deleteMany({ where: { passportCountryCode: P, destinationCode: D } });
  };
  beforeAll(async () => {
    await cleanup();
    await db.visaChecklist.create({
      data: {
        passportCountryCode: P,
        destinationCode: D,
        sourceUrl: 'https://example.gov/src',
        appointmentUrl: 'https://example.gov/appointments',
        lastVerifiedAt: new Date(),
        verifiedBy: 'test',
      },
    });
  });
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it('sends due reminders with the official link and schedules the next run', async () => {
    const u = await mk('rem', 'az');
    const monday8 = new Date('2027-01-04T04:00:00Z');
    const r = await reminderRepo.createReminder(
      db,
      u.id,
      {
        passportCountryCode: P,
        destinationCode: D,
        daysOfWeek: [1],
        timeOfDay: '09:00',
        timezone: 'Asia/Baku',
        channels: ['email'],
      },
      monday8,
    );
    const rec = new Recorder();
    const now = new Date('2027-01-04T05:00:30Z');
    const s = await runDueReminders({
      db,
      notifiers: [rec],
      siteUrl: 'http://site',
      now,
      log: () => {},
    });
    const mine = rec.sent.filter((x) => x.to === u.email);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.m.subject).toBe('Xatırlatma: İtaliya viza növbəsini yoxlayın');
    expect(mine[0]?.m.url).toBe('https://example.gov/appointments');
    expect(s.sent).toBeGreaterThanOrEqual(1);
    const after = await db.reminder.findUniqueOrThrow({ where: { id: r.id } });
    expect(after.nextRunAt?.toISOString()).toBe('2027-01-11T05:00:00.000Z');
    // Running again at the same time sends nothing new
    await runDueReminders({ db, notifiers: [rec], siteUrl: 'http://site', now, log: () => {} });
    expect(rec.sent.filter((x) => x.to === u.email)).toHaveLength(1);
  });

  it('fans out a report to watchers once, excluding the reporter, with throttling', async () => {
    const reporter = await mk('reporter');
    const w1 = await mk('w1');
    const w2 = await mk('w2');
    for (const u of [reporter, w1, w2]) await reminderRepo.setWatch(db, u.id, P, D, ['email']);
    await db.slotWatch.updateMany({
      where: { userId: w2.id },
      data: { lastNotifiedAt: new Date() },
    });

    const slotDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    await reminderRepo.createReport(db, reporter.id, {
      passportCountryCode: P,
      destinationCode: D,
      slotDate,
      slotTime: '10:30',
      centre: 'Baku',
    });
    const rec = new Recorder();
    const s = await runSlotFanout({ db, notifiers: [rec], siteUrl: 'http://site', log: () => {} });
    expect(rec.sent.map((x) => x.to)).toEqual([w1.email]); // w2 throttled, reporter excluded
    expect(s.throttled).toBe(1);
    expect(rec.sent[0]?.m.subject).toMatch(/^Italy: free visa appointment — .*10:30 · Baku$/);
    expect(rec.sent[0]?.m.url).toBe('https://example.gov/appointments');

    await runSlotFanout({ db, notifiers: [rec], siteUrl: 'http://site', log: () => {} });
    expect(rec.sent).toHaveLength(1); // already notified
  });

  it('closes voted-down reports without notifying anyone', async () => {
    const reporter = await mk('down-reporter');
    const watcher = await mk('down-watcher');
    await reminderRepo.setWatch(db, watcher.id, P, D, ['email']);
    const slotDate = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const report = await reminderRepo.createReport(db, reporter.id, {
      passportCountryCode: P,
      destinationCode: D,
      slotDate,
      slotTime: '',
      centre: '',
    });
    await db.slotReport.update({ where: { id: report.id }, data: { goneCount: 2 } });
    const rec = new Recorder();
    const s = await runSlotFanout({ db, notifiers: [rec], siteUrl: 'http://site', log: () => {} });
    expect(rec.sent).toHaveLength(0);
    expect(s.skipped).toBe(1);
    expect(
      (await db.slotReport.findUnique({ where: { id: report.id } }))?.notifiedAt,
    ).not.toBeNull();
  });

  it('stores official slots once and labels them as official', async () => {
    const slotDate = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);
    const provider = new MockAppointmentAvailabilityProvider({
      [`${P}-${D}`]: [{ slotDate, slotTime: '09:15', centre: null }],
    });
    const first = await runOfficialAvailability({
      db,
      notifiers: [],
      siteUrl: 'http://site',
      provider,
    });
    const second = await runOfficialAvailability({
      db,
      notifiers: [],
      siteUrl: 'http://site',
      provider,
    });
    expect([first.added, second.added]).toEqual([1, 0]);
    await db.slotWatch.updateMany({
      where: { passportCountryCode: P },
      data: { lastNotifiedAt: null },
    });
    const rec = new Recorder();
    await runSlotFanout({ db, notifiers: [rec], siteUrl: 'http://site', log: () => {} });
    // Other suites share the database: look only at this suite's destination.
    const mine = rec.sent.filter((x) => x.m.subject.startsWith('Italy'));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((x) => x.m.text.startsWith('According to the official source'))).toBe(true);
  });
});
