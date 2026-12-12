import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import { exportUserData } from '../src/repositories/export';
import { PrismaTelegramLinkStore, savePushSubscription } from '../src/repositories/notifications';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('user data export (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it('includes the user’s data, decrypted, and leaves out hashes and push endpoints', async () => {
    const u = await db.user.create({
      data: { email: `export-${Date.now()}@example.test`, homeAirport: 'GYD', locale: 'en' },
    });
    ids.push(u.id);
    const chat = `8${Date.now()}`;
    await new PrismaTelegramLinkStore(db).linkChat(u.id, chat);
    await savePushSubscription(db, u.id, {
      endpoint: `https://push.example.test/export-${Date.now()}`,
      p256dh: 'p',
      auth: 'a',
    });
    await db.reminder.create({
      data: {
        userId: u.id,
        passportCountryCode: 'AZ',
        destinationCode: 'DE',
        daysOfWeek: [1],
        timeOfDay: '09:00',
        timezone: 'Asia/Baku',
        channels: ['email'],
      },
    });

    const data = await exportUserData(db, u.id);
    expect(data?.profile).toMatchObject({ id: u.id, email: u.email, homeAirport: 'GYD' });
    expect(data?.notifications.telegramChatId).toBe(chat);
    expect(data?.notifications.browserPushSubscriptions).toHaveLength(1);
    expect(data?.reminders).toHaveLength(1);
    const json = JSON.stringify(data);
    expect(json).not.toContain('push.example.test');
    expect(json).not.toContain('Hash');
    expect(json).not.toContain('"userId"');
    expect(await exportUserData(db, 'missing')).toBeNull();
  });
});
