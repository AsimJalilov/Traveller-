import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FREE, PREMIUM, tripInputSchema, type TripInput } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/trips';

const hasDb = !!process.env.DATABASE_URL;
const TODAY = '2027-03-01';

function input(start: string, end: string, over: Record<string, unknown> = {}): TripInput {
  const r = tripInputSchema('2000-01-01').safeParse({
    destinationCode: 'GE',
    originAirport: 'GYD',
    startDate: start,
    endDate: end,
    travelers: 2,
    style: 'comfort',
    ...over,
  });
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
}

describe.skipIf(!hasDb)('trip repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  const mk = async (tag: string) => {
    const u = await db.user.create({ data: { email: `trip-${tag}-${Date.now()}@example.test` } });
    users.push(u.id);
    return u.id;
  };
  let a = '';
  let b = '';
  beforeAll(async () => {
    [a, b] = [await mk('a'), await mk('b')];
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it('encrypts notes, scopes to the owner and saves switches', async () => {
    const t = await repo.createTrip(
      db,
      a,
      input('2027-04-02', '2027-04-04', {
        notes: 'Adapter + çay hədiyyə',
        flightUrl: 'https://example.com/f',
        savedPriceCents: 12345,
        savedCurrency: 'azn',
      }),
      { today: TODAY, limit: FREE.maxUpcomingTrips },
    );
    expect(t.notes).toBe('Adapter + çay hədiyyə');
    const raw = await db.trip.findUniqueOrThrow({ where: { id: t.id } });
    expect(raw.notes).not.toContain('Adapter');
    expect(raw.startDate.toISOString().slice(0, 10)).toBe('2027-04-02');
    expect(raw.savedCurrency).toBe('AZN');

    expect(await repo.getTrip(db, b, t.id)).toBeNull();
    expect((await repo.getTrip(db, a, t.id))?.notes).toBe('Adapter + çay hədiyyə');
    expect(await repo.updateTripSettings(db, b, t.id, { flightBought: true })).toBeNull();
    const s = await repo.updateTripSettings(db, a, t.id, { flightBought: true, priceEveryDays: 4 });
    expect(s).toMatchObject({ flightBought: true, priceEveryDays: 4, remindPrice: true });
    expect(await repo.setTripNotes(db, a, t.id, null)).toBe(true);
    expect((await repo.getTrip(db, a, t.id))?.notes).toBeNull();
    expect(await repo.deleteTrip(db, b, t.id)).toBe(false);
    expect(await repo.deleteTrip(db, a, t.id)).toBe(true);
  });

  it('free plan: 3 upcoming trips at a time; past trips do not count and stay listed', async () => {
    const opts = { today: TODAY, limit: FREE.maxUpcomingTrips };
    const past = await repo.createTrip(db, b, input('2027-02-01', '2027-02-03'), opts);
    for (const d of ['10', '11', '12'])
      await repo.createTrip(db, b, input(`2027-05-${d}`, `2027-05-${d}`), opts);
    await expect(
      repo.createTrip(db, b, input('2027-06-01', '2027-06-02'), opts),
    ).rejects.toBeInstanceOf(repo.TripLimitError);
    // A trip ending today still counts; the day after, a new one fits.
    expect(await repo.countUpcomingTrips(db, b, '2027-05-12')).toBe(1);
    await expect(
      repo.createTrip(db, b, input('2027-06-01', '2027-06-02'), { ...opts, today: '2027-05-10' }),
    ).rejects.toBeInstanceOf(repo.TripLimitError);
    await repo.createTrip(db, b, input('2027-06-01', '2027-06-02'), {
      ...opts,
      today: '2027-05-11',
    });
    const list = await repo.listTrips(db, b, TODAY);
    expect(list.upcoming).toHaveLength(4);
    expect(list.upcoming[0]?.startDate.toISOString().slice(0, 10)).toBe('2027-05-10');
    expect(list.past.map((t) => t.id)).toEqual([past.id]);

    // Moving the past trip into the future counts against the limit too.
    await expect(
      repo.updateTrip(db, b, past.id, input('2027-07-01', '2027-07-02'), opts),
    ).rejects.toBeInstanceOf(repo.TripLimitError);
    // Premium: up to 30.
    const premium = { today: TODAY, limit: PREMIUM.maxUpcomingTrips };
    expect(
      (await repo.updateTrip(db, b, past.id, input('2027-07-01', '2027-07-02'), premium))
        ?.startDate,
    ).toBeTruthy();
    expect(await repo.updateTrip(db, a, past.id, input('2027-07-01', '2027-07-02'), premium)).toBe(
      null,
    );
    const keys = await repo.savedTripKeys(db, b, TODAY);
    expect(keys.get(repo.tripKey('GE', '2027-07-01', '2027-07-02'))).toBe(past.id);
  });

  it('premium plan: the 31st upcoming trip is refused', async () => {
    const c = await mk('c');
    const opts = { today: TODAY, limit: PREMIUM.maxUpcomingTrips };
    await db.trip.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        userId: c,
        destinationCode: 'TR',
        originAirport: 'GYD',
        startDate: new Date(Date.UTC(2027, 7, 1 + i)),
        endDate: new Date(Date.UTC(2027, 7, 1 + i)),
      })),
    });
    await expect(
      repo.createTrip(db, c, input('2027-09-10', '2027-09-11'), opts),
    ).rejects.toBeInstanceOf(repo.TripLimitError);
  });

  it('exports trips with decrypted notes and the reminder log; deletion removes everything', async () => {
    const d = await mk('d');
    const t = await repo.createTrip(db, d, input('2027-04-02', '2027-04-04', { notes: 'Gizli' }), {
      today: TODAY,
      limit: 3,
    });
    await db.tripReminderLog.create({ data: { tripId: t.id, kind: 'departure', step: '7' } });
    // createTrip made the hidden price watch.
    const alert = await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } });
    await db.priceSnapshot.create({
      data: { alertId: alert.id, priceCents: 9000, currency: 'USD', provider: 'mock' },
    });
    const data = await exportUserData(db, d);
    expect(data?.trips).toHaveLength(1);
    expect(data?.trips[0]).toMatchObject({
      notes: 'Gizli',
      flightBought: false,
      style: 'comfort',
      reminderLog: [{ kind: 'departure', step: '7' }],
      priceWatch: { destination: 'TBS', snapshots: [{ priceCents: 9000 }] },
    });
    expect(data?.priceAlerts).toHaveLength(0);
    expect(JSON.stringify(data)).not.toContain('"userId"');

    await db.user.delete({ where: { id: d } });
    expect(await db.trip.count({ where: { id: t.id } })).toBe(0);
    expect(await db.priceAlert.count({ where: { id: alert.id } })).toBe(0);
    expect(await db.tripReminderLog.count({ where: { tripId: t.id } })).toBe(0);
  });

  it('keeps the hidden price watch in step with the trip', async () => {
    const e = await mk('e');
    const opts = { today: TODAY, limit: 3 };
    const t = await repo.createTrip(db, e, input('2027-05-02', '2027-05-06'), opts);
    const first = await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } });
    expect(first).toMatchObject({ active: true, destination: 'TBS', nights: 4, notifyRise: true });
    await db.priceAlert.update({
      where: { id: first.id },
      data: { lastNotifiedPriceCents: 9000, lastNotifiedAt: new Date() },
    });
    await db.priceSnapshot.create({
      data: { alertId: first.id, priceCents: 9000, currency: 'USD', provider: 'mock' },
    });

    // Same route and dates: the price history stays.
    await repo.updateTripSettings(db, e, t.id, { priceEveryDays: 4 }, TODAY);
    expect(await db.priceSnapshot.count({ where: { alertId: first.id } })).toBe(1);

    // New dates: a fresh history, and the next update gives the current price only.
    await repo.updateTrip(db, e, t.id, input('2027-05-09', '2027-05-12'), opts);
    const moved = await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } });
    expect(moved).toMatchObject({ id: first.id, nights: 3, lastNotifiedPriceCents: null });
    expect(await db.priceSnapshot.count({ where: { alertId: first.id } })).toBe(0);

    await repo.updateTripSettings(db, e, t.id, { flightBought: true }, TODAY);
    expect((await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } })).active).toBe(false);
    await repo.updateTripSettings(db, e, t.id, { flightBought: false }, TODAY);
    expect((await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } })).active).toBe(true);

    // A destination without a known airport has no watch.
    const x = await repo.createTrip(
      db,
      e,
      input('2027-06-02', '2027-06-04', { destinationCode: 'TV' }),
      opts,
    );
    expect(await db.priceAlert.count({ where: { tripId: x.id } })).toBe(0);

    await repo.deleteTrip(db, e, t.id);
    expect(await db.priceAlert.count({ where: { id: first.id } })).toBe(0);
  });

  it('"when to buy": off by default, copied to the watch, reset when the dates change, exported', async () => {
    const f = await mk('f');
    const opts = { today: TODAY, limit: 3 };
    const t = await repo.createTrip(db, f, input('2027-05-02', '2027-05-06'), opts);
    expect(t.remindBuyAdvice).toBe(false);
    const w = await db.priceAlert.findUniqueOrThrow({ where: { tripId: t.id } });
    expect(w.notifyBuyAdvice).toBe(false);

    await repo.updateTripSettings(db, f, t.id, { remindBuyAdvice: true }, TODAY);
    await db.priceAlert.update({
      where: { id: w.id },
      data: { buyAdviceState: 'buy', buyAdviceNotifiedAt: new Date() },
    });
    expect(await db.priceAlert.findUniqueOrThrow({ where: { id: w.id } })).toMatchObject({
      notifyBuyAdvice: true,
      buyAdviceState: 'buy',
    });
    const data = await exportUserData(db, f);
    expect(data?.trips[0]).toMatchObject({
      remindBuyAdvice: true,
      priceWatch: { notifyBuyAdvice: true, buyAdviceState: 'buy' },
    });
    expect(data?.trips[0]?.priceWatch?.buyAdviceNotifiedAt).toBeInstanceOf(Date);

    // New dates: one new buy message becomes possible; the switch stays on.
    await repo.updateTrip(db, f, t.id, input('2027-05-09', '2027-05-12'), opts);
    expect(await db.priceAlert.findUniqueOrThrow({ where: { id: w.id } })).toMatchObject({
      notifyBuyAdvice: true,
      buyAdviceState: null,
      buyAdviceNotifiedAt: null,
    });
  });
});
