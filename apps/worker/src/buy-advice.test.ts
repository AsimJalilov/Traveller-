import { afterAll, describe, expect, it } from 'vitest';
import { ConsoleNotifier, type FlightProvider, type FlightQuote } from '@travelapp/core';
import { createPrismaClient } from '@travelapp/db';
import { runAlertChecks } from './alerts';

// Integration: real database, a stub flight provider with a price we set, console notifier.
const hasDb = !!process.env.DATABASE_URL;

class StubFlights implements FlightProvider {
  readonly name = 'stub-buy-advice';
  price = 10_000;
  async cheapestRoundTrip(q: { origin: string; destination: string }): Promise<FlightQuote> {
    return {
      provider: this.name,
      origin: q.origin,
      destination: q.destination,
      departDate: '2027-04-20',
      returnDate: '2027-04-25',
      pricePerPersonCents: this.price,
      currency: 'USD',
      airline: null,
      transfers: 0,
      bookingUrl: 'https://example.test',
    };
  }
  async cheapestByDay() {
    return [];
  }
}

describe.skipIf(!hasDb)('"When to buy" notification (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const stamp = Date.now();
  const userIds: string[] = [];
  const start = new Date('2027-03-01T08:00:00Z');
  const hours = (h: number) => new Date(start.getTime() + h * 3_600_000);
  const flights = new StubFlights();
  const notifier = new ConsoleNotifier(() => undefined);
  const mine = (prefix: string) => notifier.sent.filter((x) => x.to?.startsWith(prefix));

  async function makeAlert(prefix: string, opts: { premium?: boolean; maxPriceCents?: number }) {
    const u = await db.user.create({
      data: { email: `${prefix}-${stamp}@example.test`, locale: 'az', currency: 'USD' },
    });
    userIds.push(u.id);
    if (opts.premium)
      await db.subscription.create({
        data: {
          userId: u.id,
          provider: 'mock',
          externalId: `bt-${prefix}-${stamp}`,
          period: 'monthly',
          status: 'active',
          currentPeriodEnd: new Date('2028-01-01'),
        },
      });
    const a = await db.priceAlert.create({
      data: {
        userId: u.id,
        origin: 'GYD',
        destination: 'TBS',
        countryCode: 'GE',
        nights: 5,
        channels: ['email'],
        departFrom: new Date('2027-04-18'),
        departTo: new Date('2027-04-22'),
        maxPriceCents: opts.maxPriceCents ?? 100,
        dropPercent: null,
        notifyBuyAdvice: true,
        lastCheckedAt: hours(-7),
      },
    });
    // Six earlier checks at $100 over three days: enough history for advice.
    await db.priceSnapshot.createMany({
      data: Array.from({ length: 6 }, (_, i) => ({
        alertId: a.id,
        priceCents: 10_000,
        currency: 'USD',
        provider: 'stub',
        departDate: new Date('2027-04-20'),
        returnDate: new Date('2027-04-25'),
        capturedAt: hours(-72 + i * 12),
      })),
    });
    return a;
  }

  const run = (at: Date) =>
    runAlertChecks({
      db,
      flights,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      intervalHours: 6,
      premiumIntervalHours: 1,
      now: at,
      log: () => undefined,
    });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it('free and Premium: normal → buy sends one message; buy again and wait → buy send nothing; reset allows one more', async () => {
    const free = await makeAlert('bt-free', {});
    const premium = await makeAlert('bt-premium', { premium: true });
    const state = async (id: string) =>
      (await db.priceAlert.findUniqueOrThrow({ where: { id } })).buyAdviceState;

    flights.price = 10_000; // usual price
    await run(start);
    expect(await state(free.id)).toBe('normal');
    expect(await state(premium.id)).toBe('normal');
    expect(mine('bt-free')).toHaveLength(0);

    flights.price = 8_500; // 15 % below usual
    await run(hours(7));
    expect(await state(free.id)).toBe('buy');
    expect(mine('bt-free')).toHaveLength(1);
    expect(mine('bt-premium')).toHaveLength(1);
    const msg = mine('bt-free')[0]?.message;
    expect(msg?.text).toContain('indi almaq üçün yaxşı vaxt ola bilər');
    expect(msg?.text).toContain('15% aşağıdır');
    expect(msg?.text).toContain('Təxmindir');
    expect(msg?.url).toBe(`https://app.test/az/alerts/${free.id}`);

    await run(hours(14)); // still buy
    flights.price = 13_000; // wait (40+ days out, 30 % above usual)
    await run(hours(21));
    expect(await state(free.id)).toBe('wait');
    flights.price = 7_000; // buy again
    await run(hours(28));
    expect(await state(free.id)).toBe('buy');
    expect(mine('bt-free')).toHaveLength(1);
    expect(mine('bt-premium')).toHaveLength(1);

    // Editing the route or dates resets the state (see syncTripPriceAlert): one new message.
    await db.priceAlert.update({
      where: { id: free.id },
      data: { buyAdviceState: null, buyAdviceNotifiedAt: null },
    });
    flights.price = 6_500;
    await run(hours(35));
    expect(mine('bt-free')).toHaveLength(2);
  });

  it('switch off (the default): no buy message', async () => {
    const a = await makeAlert('bt-off', {});
    await db.priceAlert.update({ where: { id: a.id }, data: { notifyBuyAdvice: false } });
    flights.price = 10_000;
    await run(hours(100));
    flights.price = 8_000;
    await run(hours(107));
    expect((await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } })).buyAdviceState).toBe(
      'buy',
    );
    expect(mine('bt-off')).toHaveLength(0);
  });

  it('price alert and buy advice in the same check → exactly one message with both', async () => {
    const a = await makeAlert('bt-merge', { maxPriceCents: 9_000 });
    flights.price = 10_000;
    await run(hours(200));
    expect(mine('bt-merge')).toHaveLength(0);
    flights.price = 8_500; // under the $90 target and 15 % below usual
    await run(hours(207));
    const sent = mine('bt-merge');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.message.subject).toContain('hədəf');
    expect(sent[0]?.message.text).toContain('indi almaq üçün yaxşı vaxt ola bilər');
    const row = await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.buyAdviceState).toBe('buy');
    expect(row.buyAdviceNotifiedAt).not.toBeNull();
    expect(row.lastNotifiedAt).not.toBeNull();
  });

  it('cooldown: a buy flip within 12 h of the last message waits, then sends once', async () => {
    const a = await makeAlert('bt-cool', {});
    flights.price = 10_000;
    await run(hours(300));
    // A price-move message went out 2 h before the flip.
    await db.priceAlert.update({ where: { id: a.id }, data: { lastNotifiedAt: hours(305) } });
    flights.price = 8_500;
    await run(hours(307));
    let row = await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } });
    expect(mine('bt-cool')).toHaveLength(0);
    // Not sent yet: the previous state stays so the next check tries again.
    expect(row.buyAdviceState).toBe('normal');
    expect(row.buyAdviceNotifiedAt).toBeNull();
    await run(hours(318)); // 13 h after the last message
    row = await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } });
    expect(mine('bt-cool')).toHaveLength(1);
    expect(row.buyAdviceState).toBe('buy');
    await run(hours(325));
    expect(mine('bt-cool')).toHaveLength(1);
  });

  it('paused alerts and deleted accounts get no buy message', async () => {
    const paused = await makeAlert('bt-paused', {});
    const gone = await makeAlert('bt-gone', {});
    flights.price = 10_000;
    await run(hours(400));
    await db.priceAlert.update({ where: { id: paused.id }, data: { active: false } });
    await db.user.update({ where: { id: gone.userId }, data: { deletedAt: hours(401) } });
    flights.price = 8_000;
    await run(hours(407));
    await run(hours(414));
    expect(mine('bt-paused')).toHaveLength(0);
    expect(mine('bt-gone')).toHaveLength(0);
    const p = await db.priceAlert.findUniqueOrThrow({ where: { id: paused.id } });
    expect(p.buyAdviceState).toBe('normal'); // not checked while paused
    expect(p.buyAdviceNotifiedAt).toBeNull();
  });
});
