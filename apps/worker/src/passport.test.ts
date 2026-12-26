import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NotificationMessage, Notifier, Recipient } from '@travelapp/core';
import { createPrismaClient, passportRepo } from '@travelapp/db';
import { runPassportReminders } from './passport';

const hasDb = !!process.env.DATABASE_URL;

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

/** 10:00 Asia/Baku on a day (06:00 UTC). */
const at = (day: string, utcHour = 6) =>
  new Date(`${day}T${String(utcHour).padStart(2, '0')}:00:00Z`);

describe.skipIf(!hasDb)('passport-reminders (integration, fake clock, AC11)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  const stamp = Date.now();
  const user = async (tag: string, locale: 'az' | 'en' | 'ru' | 'tr' = 'az') => {
    const u = await db.user.create({
      data: { email: `pv-worker-${tag}-${stamp}@example.test`, locale },
    });
    ids.push(u.id);
    return u;
  };
  const setExpiry = (
    userId: string,
    expiresOn: string | null,
    setAt: Date,
    remindExpiry?: boolean,
  ) =>
    db.$transaction((tx) =>
      passportRepo.savePrimaryPassport(
        tx,
        userId,
        { countryCode: 'AZ', expiresOn, remindExpiry },
        setAt,
      ),
    );
  const run = (rec: Recorder, now: Date) =>
    runPassportReminders({
      db,
      notifiers: [rec],
      siteUrl: 'https://travel.example',
      now,
      batchSize: 2,
      onlyUserIds: new Set(ids),
    });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  let main = '';
  beforeAll(async () => {
    main = (await user('main')).id;
    await setExpiry(main, '2027-12-15', at('2026-12-27'));
  });

  it('9, 6 and 3 months once each, not before 09:00 Baku', async () => {
    const rec = new Recorder();
    const mine = () => rec.sent.filter((s) => s.to?.includes('-main-'));
    await run(rec, at('2027-03-14'));
    expect(mine()).toHaveLength(0);
    // 08:30 Baku on the step day (04:30 UTC): too early.
    await run(rec, new Date('2027-03-15T04:30:00Z'));
    expect(mine()).toHaveLength(0);
    await run(rec, at('2027-03-15'));
    expect(mine()).toHaveLength(1);
    expect(mine()[0]?.m.text).toContain('9 ay');
    expect(mine()[0]?.m.url).toBe('https://travel.example/az/passport');
    await run(rec, at('2027-03-15', 12));
    expect(mine()).toHaveLength(1);
    // Worker down 15 Jun – 1 Jul: "6" sent once, late.
    await run(rec, at('2027-07-02'));
    await run(rec, at('2027-07-03'));
    expect(mine()).toHaveLength(2);
    expect(mine()[1]?.m.text).toContain('6 ay');
    await run(rec, at('2027-09-15'));
    expect(mine()).toHaveLength(3);
    expect(mine()[2]?.m.text).toContain('3 ay');
    // Nothing on or after expiry.
    await run(rec, at('2027-12-15'));
    expect(mine()).toHaveLength(3);
    const logs = await db.passportReminderLog.findMany({
      where: { passport: { userId: main } },
      select: { step: true },
    });
    expect(logs.map((l) => l.step).sort()).toEqual(['3', '6', '9']);
  });

  it('date set 5 months before expiry → only "3"; off → nothing; deleted user → nothing', async () => {
    const late = await user('late');
    await setExpiry(late.id, '2027-12-15', at('2027-07-15'));
    const off = await user('off');
    await setExpiry(off.id, '2027-12-15', at('2026-12-27'), false);
    const gone = await user('gone');
    await setExpiry(gone.id, '2027-12-15', at('2026-12-27'));
    await db.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    const rec = new Recorder();
    const of = (tag: string) => rec.sent.filter((s) => s.to?.includes(`-${tag}-`));
    await run(rec, at('2027-07-20'));
    await run(rec, at('2027-09-15'));
    expect(of('late')).toHaveLength(1);
    expect(of('late')[0]?.m.text).toContain('3 ay');
    expect(of('off')).toHaveLength(0);
    expect(of('gone')).toHaveLength(0);
  });

  it('changing the date resets the logs; the new date gets its own steps', async () => {
    const u = await user('change', 'en');
    await setExpiry(u.id, '2027-12-15', at('2026-12-27'));
    const rec = new Recorder();
    const mine = () => rec.sent.filter((s) => s.to?.includes('-change-'));
    await run(rec, at('2027-03-16'));
    expect(mine()).toHaveLength(1);
    await setExpiry(u.id, '2028-03-16', at('2027-03-16'));
    expect(await db.passportReminderLog.count({ where: { passport: { userId: u.id } } })).toBe(0);
    await run(rec, at('2027-06-16'));
    expect(mine()).toHaveLength(2);
    expect(mine()[1]?.m.text).toContain('9 months');
    expect(mine()[1]?.m.url).toBe('https://travel.example/en/passport');
  });

  it('message counts failing upcoming trips', async () => {
    const u = await user('trip');
    await setExpiry(u.id, '2027-12-15', at('2026-12-27'));
    await db.trip.create({
      data: {
        userId: u.id,
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: new Date('2027-12-10T00:00:00Z'),
        endDate: new Date('2027-12-20T00:00:00Z'),
      },
    });
    const rec = new Recorder();
    await run(rec, at('2027-09-15'));
    const m = rec.sent.find((s) => s.to?.includes('-trip-'));
    expect(m?.m.text).toContain('Gürcüstan');
  });
});
