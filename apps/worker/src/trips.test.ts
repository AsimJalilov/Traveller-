import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConsoleNotifier,
  type FlightProvider,
  type FlightQuery,
  type TripInput,
} from '@travelapp/core';
import { alertRepo, createPrismaClient, tripRepo } from '@travelapp/db';
import { runTripReminders } from './trips';

// Integration: real database, a stub flight price, console notifier.
const hasDb = !!process.env.DATABASE_URL;

class StubFlights implements FlightProvider {
  readonly name = 'stub';
  price = 20_000;
  calls = 0;
  async cheapestByDay() {
    return [];
  }
  async cheapestRoundTrip(q: FlightQuery) {
    this.calls++;
    return {
      provider: this.name,
      origin: q.origin,
      destination: q.destination,
      departDate: q.departDate,
      returnDate: q.returnDate,
      pricePerPersonCents: this.price,
      currency: 'USD',
      airline: null,
      transfers: 0,
      bookingUrl: 'https://example.com/f',
    };
  }
}

const input = (over: Partial<TripInput> = {}): TripInput => ({
  destinationCode: 'GE',
  originAirport: 'GYD',
  startDate: '2027-03-20',
  endDate: '2027-03-23',
  travelers: 1,
  style: 'budget',
  flightUrl: null,
  hotelUrl: null,
  savedPriceCents: null,
  savedHotelCents: null,
  savedCurrency: null,
  notes: 'Private: passport in the blue bag',
  ...over,
});

describe.skipIf(!hasDb)('runTripReminders (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const email = `worker-trips-${Date.now()}@example.test`;
  let userId = '';
  let tripA = '';
  let tripB = '';
  const flights = new StubFlights();
  const notifier = new ConsoleNotifier(() => undefined);
  const mine = () => notifier.sent.filter((x) => x.to === email).map((x) => x.message);
  const run = (at: string) =>
    runTripReminders({
      db,
      flights,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      now: new Date(at),
      log: () => undefined,
    });

  beforeAll(async () => {
    const u = await db.user.create({ data: { email, locale: 'en', currency: 'USD' } });
    userId = u.id;
    const opts = { today: '2027-03-01', limit: 10 };
    const a = await tripRepo.createTrip(db, userId, input(), opts);
    tripA = a.id;
    await tripRepo.updateTripSettings(db, userId, tripA, {
      remindHotel: true,
      remindChecklist: false,
    });
    const b = await tripRepo.createTrip(db, userId, input({ startDate: '2027-03-21' }), opts);
    tripB = b.id;
    await tripRepo.updateTripSettings(
      db,
      userId,
      tripB,
      { flightBought: true, remindDeparture: false, remindChecklist: false },
      '2027-03-01',
    );
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('keeps a hidden price watch in step with the trip', async () => {
    const a = await db.priceAlert.findUnique({ where: { tripId: tripA } });
    expect(a).toMatchObject({ active: true, origin: 'GYD', destination: 'TBS', nights: 3 });
    expect(a?.maxPriceCents).toBe(0);
    // Flight bought: the watch is paused at once.
    expect((await db.priceAlert.findUnique({ where: { tripId: tripB } }))?.active).toBe(false);
    // Not on the alerts list and not in the regular alert checks.
    expect(await db.priceAlert.count({ where: { userId, tripId: null } })).toBe(0);
    const due = await alertRepo.dueAlerts(db, 6, new Date('2027-03-13T06:00:00Z'), 10_000);
    expect(due.filter((x) => x.userId === userId)).toHaveLength(0);
  });

  it('sends nothing before 09:00 Baku', async () => {
    const s = await run('2027-03-13T04:30:00Z');
    expect(s.ran).toBe(false);
    expect(mine()).toHaveLength(0);
  });

  it('sends each step once even when run twice', async () => {
    await run('2027-03-13T06:00:00Z');
    await run('2027-03-13T07:00:00Z');
    const subjects = mine().map((m) => m.subject);
    expect(subjects).toEqual([
      '7 days to go until your Georgia trip',
      'Georgia: hotel not booked yet',
      'GYD → Georgia (TBS): flights now $200',
    ]);
    for (const m of mine()) {
      expect(m.url).toBe(`https://app.test/en/trips/${tripA}`);
      expect(`${m.subject} ${m.text}`).not.toContain('passport');
    }
    const logs = await db.tripReminderLog.findMany({ where: { tripId: tripA } });
    expect(logs.map((l) => `${l.kind}:${l.step}`).sort()).toEqual([
      'departure:7',
      'hotel:14',
      'price:2027-03-13',
    ]);
    expect(await db.tripReminderLog.count({ where: { tripId: tripB } })).toBe(0);
  });

  it('next price update after 3 days says how much it moved', async () => {
    flights.price = 23_000;
    await run('2027-03-15T06:00:00Z'); // 2 days: not yet
    expect(mine()).toHaveLength(3);
    await run('2027-03-16T06:00:00Z');
    await run('2027-03-16T09:00:00Z');
    expect(mine()).toHaveLength(4);
    const m = mine()[3];
    expect(m?.subject.replace(/\u00a0/g, ' ')).toBe(
      'GYD → Georgia (TBS): flights up 15% — now $230',
    );
    expect(m?.text.replace(/\u00a0/g, ' ')).toContain('+$30 (15%) since the last update.');
    const snapshots = await db.priceSnapshot.count({
      where: { alert: { tripId: tripA } },
    });
    expect(snapshots).toBe(2);
  });

  it('flight bought stops price updates at once', async () => {
    await tripRepo.updateTripSettings(db, userId, tripA, { flightBought: true }, '2027-03-16');
    expect((await db.priceAlert.findUnique({ where: { tripId: tripA } }))?.active).toBe(false);
    const calls = flights.calls;
    await run('2027-03-19T06:00:00Z');
    expect(flights.calls).toBe(calls);
    const subjects = mine().map((m) => m.subject);
    expect(subjects.slice(4)).toEqual(['Your Georgia trip is tomorrow!']);
    expect(subjects.filter((s) => s.includes('flights'))).toHaveLength(2);
  });

  it('nothing for trips that have started', async () => {
    await run('2027-03-21T06:00:00Z');
    await run('2027-03-25T06:00:00Z');
    expect(mine()).toHaveLength(5);
  });
});

describe.skipIf(!hasDb)('runTripReminders price period of 4 days (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const email = `worker-trips-4d-${Date.now()}@example.test`;
  let userId = '';
  const flights = new StubFlights();
  const notifier = new ConsoleNotifier(() => undefined);
  const prices = () =>
    notifier.sent.filter((x) => x.to === email && x.message.subject.includes('flights'));
  const run = (at: string) =>
    runTripReminders({
      db,
      flights,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      now: new Date(at),
      log: () => undefined,
    });

  beforeAll(async () => {
    const u = await db.user.create({ data: { email, locale: 'en', currency: 'USD' } });
    userId = u.id;
    const t = await tripRepo.createTrip(db, userId, input({ startDate: '2027-04-20' }), {
      today: '2027-03-01',
      limit: 10,
    });
    await tripRepo.updateTripSettings(
      db,
      userId,
      t.id,
      { priceEveryDays: 4, remindDeparture: false, remindChecklist: false },
      '2027-03-01',
    );
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('sends one update per 4 days, never on day 3, once even when run twice', async () => {
    await run('2027-04-01T06:00:00Z');
    expect(prices()).toHaveLength(1);
    flights.price = 18_000;
    await run('2027-04-04T06:00:00Z'); // 3 days: not yet with a 4-day period
    expect(prices()).toHaveLength(1);
    await run('2027-04-05T06:00:00Z');
    await run('2027-04-05T10:00:00Z');
    expect(prices()).toHaveLength(2);
    expect(prices()[1]?.message.subject.replace(/\u00a0/g, ' ')).toBe(
      'GYD → Georgia (TBS): flights down 10% — now $180',
    );
  });
});
