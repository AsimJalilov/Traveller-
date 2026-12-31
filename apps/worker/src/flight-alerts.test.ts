import { afterAll, describe, expect, it } from 'vitest';
import type { NotificationMessage, Notifier, Recipient } from '@travelapp/core';
import { MockBookingChangeProvider } from '@travelapp/core/booking';
import { MockFlightStatusProvider } from '@travelapp/core/compensation';
import { createPrismaClient, flightRepo } from '@travelapp/db';
import {
  MemoryDailyCounter,
  runBookingChangeNotices,
  runBookingChangePoll,
  runFlightStatusChecks,
} from './flight-alerts';

const hasDb = !!process.env.DATABASE_URL;

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: NotificationMessage[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(_r: Recipient, m: NotificationMessage) {
    this.sent.push(m);
  }
}

const DATE = '2027-01-05';

describe.skipIf(!hasDb)('flight-status worker (integration, mock scenarios, fake clock)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  const stamp = Date.now();

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it('walks ZZ1–ZZ8 through a day and notifies each change once (AC4–AC8)', async () => {
    const u = await db.user.create({ data: { email: `flight-worker-${stamp}@example.test` } });
    ids.push(u.id);
    const trip = await db.trip.create({
      data: {
        userId: u.id,
        destinationCode: 'TR',
        originAirport: 'GYD',
        startDate: new Date(`${DATE}T00:00:00Z`),
        endDate: new Date('2027-01-10T00:00:00Z'),
      },
    });
    const created = new Date('2027-01-01T00:00:00Z');
    for (const n of ['ZZ1', 'ZZ2', 'ZZ3', 'ZZ4', 'ZZ5', 'ZZ6']) {
      await flightRepo.addFlight(
        db,
        u.id,
        { tripId: trip.id, bookingId: null, flightNumber: n, date: DATE, delayThreshold: 15 },
        created,
      );
    }
    await expect(
      flightRepo.addFlight(
        db,
        u.id,
        { tripId: trip.id, bookingId: null, flightNumber: 'ZZ1', date: DATE, delayThreshold: 15 },
        created,
      ),
    ).rejects.toMatchObject({ code: 'duplicate' });
    // The trip holds 6; ZZ7 / ZZ8 go on a booking-less second trip-free row (no trip).
    for (const n of ['ZZ7', 'ZZ8'])
      await flightRepo.addFlight(
        db,
        u.id,
        { tripId: null, bookingId: null, flightNumber: n, date: DATE, delayThreshold: 15 },
        created,
      );
    await expect(
      flightRepo.addFlight(
        db,
        u.id,
        { tripId: trip.id, bookingId: null, flightNumber: 'TK1', date: DATE, delayThreshold: 15 },
        created,
      ),
    ).rejects.toMatchObject({ code: 'flight_limit' });
    // No plaintext flight number or date in the row.
    const raw = await db.trackedFlight.findFirst({ where: { userId: u.id } });
    expect(raw?.flightNumber.startsWith('v1.')).toBe(true);
    expect(raw?.flightDate.startsWith('v1.')).toBe(true);
    expect(JSON.stringify(raw)).not.toContain('ZZ1');

    const rec = new Recorder();
    let clock = new Date('2027-01-02T00:00:00Z');
    const provider = new MockFlightStatusProvider(() => clock);
    const counter = new MemoryDailyCounter();
    const run = () =>
      runFlightStatusChecks({
        db,
        notifiers: [rec],
        siteUrl: 'https://travel.example',
        provider,
        counter,
        dailyCap: 1000,
        now: clock,
        onlyUserIds: [u.id],
      });
    let calls = 0;
    const first = await run();
    expect(first.due).toBe(0); // nothing before two days ahead
    while (clock < new Date('2027-01-06T12:00:00Z')) {
      clock = new Date(clock.getTime() + 5 * 60_000);
      calls += (await run()).calls;
    }
    const subjects = rec.sent.map((m) => m.subject);
    expect(subjects.filter((s) => s.startsWith('ZZ 2 gecikir'))).toEqual(['ZZ 2 gecikir · 45 dəq']);
    expect(subjects.filter((s) => s.startsWith('ZZ 3 gecikir'))).toEqual([
      'ZZ 3 gecikir · 200 dəq',
    ]);
    expect(subjects).toContain('ZZ 4 ləğv edildi');
    expect(subjects).toContain('ZZ 5: çıxış dəyişdi · A5 → B12');
    expect(subjects).toContain('ZZ 6 yönləndirildi');
    expect(subjects).toContain('ZZ 7: terminal dəyişdi · 1 → 2');
    expect(subjects.filter((s) => s.startsWith('ZZ 8 gecikir'))).toEqual(['ZZ 8 gecikir · 20 dəq']);
    // No notice for ZZ1 (on time; first gate silent).
    expect(subjects.some((s) => s.startsWith('ZZ 1'))).toBe(false);
    // Compensation link: ZZ3 (VIE → GYD, 200 min) and ZZ4 (IST cancelled), not ZZ2.
    const text = (p: string) => rec.sent.find((m) => m.subject.startsWith(p))?.text ?? '';
    expect(text('ZZ 3 gecikir')).toContain('/az/compensation?flight=ZZ3');
    expect(text('ZZ 4 ləğv')).toContain('type=cancellation');
    expect(text('ZZ 2 gecikir')).not.toContain('compensation');
    expect(rec.sent.every((m) => m.text.includes('(Test məlumatı)'))).toBe(true);
    expect(rec.sent[0]?.url).toMatch(/\/az\/(trips\/.+#flight-status|trips)$/);
    // Every flight finished; a bounded number of calls (cadence, not every 5 minutes).
    const rows = await flightRepo.listTripFlights(db, u.id, trip.id);
    expect(rows.every((r) => r.doneAt !== null)).toBe(true);
    expect(rows.find((r) => r.flightNumber === 'ZZ4')?.state).toBe('cancelled');
    expect(rows.find((r) => r.flightNumber === 'ZZ2')?.state).toBe('landed');
    expect(calls).toBeLessThan(8 * 22);
    // A second sweep sends nothing new.
    const before = rec.sent.length;
    clock = new Date(clock.getTime() + 60 * 60_000);
    await run();
    expect(rec.sent.length).toBe(before);
  }, 60_000);

  it('stops calling at the daily cap (AC8)', async () => {
    const u = await db.user.create({ data: { email: `flight-worker-cap-${stamp}@example.test` } });
    ids.push(u.id);
    const at = new Date('2027-02-04T06:00:00Z');
    for (const n of ['ZZ1', 'ZZ2', 'ZZ5'])
      await flightRepo.addFlight(
        db,
        u.id,
        { tripId: null, bookingId: null, flightNumber: n, date: '2027-02-05', delayThreshold: 15 },
        new Date('2027-02-01T00:00:00Z'),
      );
    const r = await runFlightStatusChecks({
      db,
      notifiers: [],
      siteUrl: 'https://travel.example',
      provider: new MockFlightStatusProvider(() => at),
      counter: new MemoryDailyCounter(),
      dailyCap: 2,
      now: at,
      onlyUserIds: [u.id],
    });
    expect(r).toMatchObject({ due: 3, calls: 2, capped: 1 });
  });

  it('booking changes: poll stores once, notices once, resolved once (AC10)', async () => {
    const u = await db.user.create({ data: { email: `flight-worker-bk-${stamp}@example.test` } });
    ids.push(u.id);
    const segs = [
      {
        durationMinutes: 150,
        segments: [
          {
            from: 'GYD',
            to: 'IST',
            departAt: '2027-03-05T06:00:00.000Z',
            arriveAt: '2027-03-05T08:30:00.000Z',
            carrier: 'J2',
            flightNumber: 'J28023',
          },
        ],
      },
    ];
    const b = await db.booking.create({
      data: {
        userId: u.id,
        provider: 'mock',
        orderId: `mock_ord_${stamp}`,
        testMode: true,
        bookingRef: 'ABC123',
        totalCents: 10000,
        currency: 'USD',
        airline: 'AZAL',
        origin: 'GYD',
        destination: 'IST',
        departAt: new Date('2027-03-05T06:00:00Z'),
        itinerary: segs,
        passengers: '[]',
        contactEmail: 'x',
        contactPhone: 'x',
      },
    });
    const now = new Date('2027-03-01T00:00:00Z');
    const provider = new MockBookingChangeProvider('schedule_change', () => now);
    const deps = { db, provider, now, everyHours: 6, onlyUserIds: [u.id] };
    expect(await runBookingChangePoll(deps)).toMatchObject({ checked: 1, created: 1 });
    // Checked recently: skipped; later: re-read, no duplicate.
    expect((await runBookingChangePoll(deps)).checked).toBe(0);
    expect(
      await runBookingChangePoll({ ...deps, now: new Date('2027-03-01T07:00:00Z') }),
    ).toMatchObject({ checked: 1, created: 0 });
    const rec = new Recorder();
    const notices = {
      db,
      notifiers: [rec],
      siteUrl: 'https://travel.example',
      onlyUserIds: [u.id],
    };
    expect((await runBookingChangeNotices(notices)).notified).toBe(1);
    expect((await runBookingChangeNotices(notices)).notified).toBe(0);
    expect(rec.sent[0]?.subject).toBe('Aviaşirkət uçuşu dəyişdi · GYD → IST');
    expect(rec.sent[0]?.text).toContain('J2 8025');
    expect(rec.sent[0]?.text).toContain('ABC123');
    expect(rec.sent[0]?.url).toBe(`https://travel.example/az/bookings/${b.id}#changes`);
    const [change] = await flightRepo.changesForBooking(db, u.id, b.id);
    expect(change?.added[0]?.segments[0]?.flightNumber).toBe('J28025');
    // The airline resolves it (seen on a later read): one more notice.
    await flightRepo.upsertBookingChange(
      db,
      b.id,
      {
        id: change?.changeId ?? '',
        orderId: b.orderId,
        kind: 'schedule_change',
        removed: [],
        added: [],
        actionTaken: 'accepted',
        actionTakenAt: '2027-03-02T00:00:00Z',
        createdAt: '2027-03-01T00:00:00Z',
      },
      'webhook',
    );
    expect((await runBookingChangeNotices(notices)).notified).toBe(1);
    expect(rec.sent[1]?.subject).toBe('Aviaşirkət dəyişikliyi həll edildi · GYD → IST');
    const raw = await db.bookingChange.findFirst({ where: { bookingId: b.id } });
    expect(raw?.data).not.toContain('J28025');
  });
});
