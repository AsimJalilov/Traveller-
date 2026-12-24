import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConsoleNotifier,
  MockCurrencyRateProvider,
  MockFlightProvider,
  convertCents,
} from '@travelapp/core';
import { formatMoney } from '@travelapp/i18n';
import { createPrismaClient } from '@travelapp/db';
import { runAlertChecks } from './alerts';

// Integration: real database, mock flights, console notifier.
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('runAlertChecks (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let userId = '';
  const now = new Date('2027-01-10T08:00:00Z');

  beforeAll(async () => {
    const u = await db.user.create({
      data: { email: `worker-alerts-${Date.now()}@example.test`, locale: 'ru' },
    });
    userId = u.id;
    const base = {
      userId,
      origin: 'GYD',
      destination: 'TBS',
      countryCode: 'GE',
      nights: 5,
      channels: ['email' as const],
    };
    await db.priceAlert.createMany({
      data: [
        {
          ...base,
          departFrom: new Date('2027-02-01'),
          departTo: new Date('2027-02-05'),
          maxPriceCents: 1_000_000,
        }, // always hit
        {
          ...base,
          departFrom: new Date('2027-02-01'),
          departTo: new Date('2027-02-05'),
          maxPriceCents: 100,
        }, // never hit
        {
          ...base,
          departFrom: new Date('2026-12-01'),
          departTo: new Date('2026-12-05'),
          maxPriceCents: 100,
        }, // expired
      ],
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('checks due alerts, notifies in the user language and expires old ones', async () => {
    const notifier = new ConsoleNotifier(() => undefined);
    const lines: string[] = [];
    const s = await runAlertChecks({
      db,
      flights: new MockFlightProvider(),
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      intervalHours: 6,
      now,
      log: (l) => lines.push(l),
    });
    const mine = await db.priceAlert.findMany({
      where: { userId },
      orderBy: [{ maxPriceCents: 'desc' }, { departTo: 'desc' }],
    });
    expect(mine.map((a) => a.active)).toEqual([true, true, false]);
    expect(mine[0]?.lastPriceCents).toBeGreaterThan(0);
    const toMe = notifier.sent.filter((x) => x.to?.startsWith('worker-alerts-'));
    expect(toMe).toHaveLength(1);
    expect(toMe[0]?.message.subject).toContain('цена достигла цели');
    expect(toMe[0]?.message.url).toMatch(/^https:\/\/app\.test\/ru\/alerts\//);
    expect(s.failed).toBe(0);

    // Running again right away: nothing of ours is due any more.
    const again = await runAlertChecks({
      db,
      flights: new MockFlightProvider(),
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      intervalHours: 6,
      now,
    });
    const stillDue = await db.priceAlert.count({
      where: { userId, active: true, lastCheckedAt: null },
    });
    expect(stillDue).toBe(0);
    expect(notifier.sent.filter((x) => x.to?.startsWith('worker-alerts-'))).toHaveLength(1);
    expect(again.failed).toBe(0);
  });

  it('tells about a price rise with the amount in the user currency', async () => {
    const u = await db.user.create({
      data: { email: `worker-rise-${Date.now()}@example.test`, locale: 'az', currency: 'EUR' },
    });
    try {
      await db.priceAlert.create({
        data: {
          userId: u.id,
          origin: 'GYD',
          destination: 'IST',
          countryCode: 'TR',
          nights: 5,
          channels: ['email'],
          departFrom: new Date('2027-02-01'),
          departTo: new Date('2027-02-05'),
          maxPriceCents: 100,
          dropPercent: 15,
          notifyRise: true,
          lastNotifiedPriceCents: 1_000, // $10 last time: any real price is a big rise
          lastNotifiedAt: new Date('2027-01-01'),
        },
      });
      const notifier = new ConsoleNotifier(() => undefined);
      await runAlertChecks({
        db,
        flights: new MockFlightProvider(),
        notifiers: [notifier],
        siteUrl: 'https://app.test',
        intervalHours: 6,
        now,
      });
      const [msg] = notifier.sent.filter((x) => x.to === u.email);
      const alert = await db.priceAlert.findFirstOrThrow({ where: { userId: u.id } });
      const rates = await new MockCurrencyRateProvider().rates('2027-01-10');
      const eur = (c: number) =>
        formatMoney('az', convertCents(c, 'USD', 'EUR', rates) ?? 0, 'EUR');
      expect(msg?.message.subject).toContain('qalxdı');
      expect(msg?.message.subject).toContain(eur(alert.lastPriceCents ?? 0));
      expect(msg?.message.text).toContain(`Əvvəl ${eur(1_000)}`);
      expect(alert.lastNotifiedPriceCents).toBe(alert.lastPriceCents);
    } finally {
      await db.user.delete({ where: { id: u.id } });
    }
  });
});
