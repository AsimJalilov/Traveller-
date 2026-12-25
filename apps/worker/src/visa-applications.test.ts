import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NotificationMessage, Notifier, Recipient } from '@travelapp/core';
import { createPrismaClient, visaApplicationRepo } from '@travelapp/db';
import { runApplicationReminders } from './visa-applications';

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

describe.skipIf(!hasDb)('visa-application-reminders (integration, fake clock)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const email = `worker-visa-app-${Date.now()}@example.test`;
  let userId = '';

  beforeAll(async () => {
    userId = (await db.user.create({ data: { email, locale: 'en' } })).id;
    const { application } = await visaApplicationRepo.createApplication(db, userId, 'AZ', {
      destinationCode: 'FR',
      visaKind: 'tourist',
    });
    await visaApplicationRepo.updateApplication(db, userId, application.id, {
      documentsReady: true,
      appointmentBooked: true,
      appointmentDate: '2027-02-10',
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  const mine = (rec: Recorder) => rec.sent.filter((s) => s.to === email);

  it('sends "appointment tomorrow" once, from 09:00 Asia/Baku the day before', async () => {
    const rec = new Recorder();
    const deps = { db, notifiers: [rec], siteUrl: 'https://travel.example' };
    // 08:30 Baku on 9 Feb (04:30 UTC): too early.
    await runApplicationReminders({ ...deps, now: new Date('2027-02-09T04:30:00Z') });
    expect(mine(rec)).toHaveLength(0);
    // 8 Feb 10:00 Baku: two days before.
    await runApplicationReminders({ ...deps, now: new Date('2027-02-08T06:00:00Z') });
    expect(mine(rec)).toHaveLength(0);
    // 9 Feb 09:00 Baku (05:00 UTC): sent.
    const r = await runApplicationReminders({ ...deps, now: new Date('2027-02-09T05:00:00Z') });
    expect(r.sent).toBeGreaterThanOrEqual(1);
    expect(mine(rec)).toHaveLength(1);
    expect(mine(rec)[0]?.m.subject).toContain('France');
    expect(mine(rec)[0]?.m.url).toBe('https://travel.example/en/visa/france');
    // Later the same day: not again.
    await runApplicationReminders({ ...deps, now: new Date('2027-02-09T12:00:00Z') });
    expect(mine(rec)).toHaveLength(1);
  });
});
