import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { signDuffelWebhook } from '@travelapp/core/booking';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/api', async () => {
  const { getPrisma } = await import('@travelapp/db');
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'az',
    apiBody: async (req: Request) => (await req.json().catch(() => null)) as unknown,
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      const user = id ? await getPrisma().user.findUnique({ where: { id } }) : null;
      return user ?? json({ error: 'unauthorized' }, { status: 401 });
    },
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));

const SECRET = 'whsec_route_test';

describe.skipIf(!hasDb)('flights API + Duffel webhook (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const stamp = Date.now();
  const ids: string[] = [];
  let userId = '';
  let otherId = '';
  let tripId = '';
  let bookingId = '';
  const orderId = `mock_ord_route_${stamp}`;

  beforeAll(async () => {
    process.env.DUFFEL_WEBHOOK_SECRET = SECRET;
    process.env.BOOKING_PROVIDER = 'mock';
    process.env.MOCK_BOOKING_CHANGE = 'cancellation';
    const u = await db.user.create({ data: { email: `flight-route-${stamp}@example.test` } });
    const o = await db.user.create({ data: { email: `flight-route-o-${stamp}@example.test` } });
    ids.push(u.id, o.id);
    userId = u.id;
    otherId = o.id;
    const trip = await db.trip.create({
      data: {
        userId,
        destinationCode: 'TR',
        originAirport: 'GYD',
        startDate: new Date('2027-01-05T00:00:00Z'),
        endDate: new Date('2027-01-10T00:00:00Z'),
      },
    });
    tripId = trip.id;
    const b = await db.booking.create({
      data: {
        userId,
        provider: 'mock',
        orderId,
        testMode: true,
        bookingRef: 'XYZ789',
        totalCents: 1,
        currency: 'USD',
        airline: 'AZAL',
        origin: 'GYD',
        destination: 'IST',
        departAt: new Date('2027-01-05T06:00:00Z'),
        itinerary: [
          {
            durationMinutes: 150,
            segments: [
              {
                from: 'GYD',
                to: 'IST',
                departAt: '2027-01-05T06:00:00.000Z',
                arriveAt: '2027-01-05T08:30:00.000Z',
                carrier: 'J2',
                flightNumber: 'J28023',
              },
            ],
          },
        ],
        passengers: '[]',
        contactEmail: 'x',
        contactPhone: 'x',
      },
    });
    bookingId = b.id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
    delete process.env.MOCK_BOOKING_CHANGE;
  });

  const call = async (method: 'GET' | 'POST', as: string | null, body?: unknown, trip = tripId) => {
    const { GET, POST } = await import('./route');
    const req = new Request(`https://x.test/api/v1/trips/${trip}/flights`, {
      method,
      headers: as ? { authorization: `Bearer ${as}` } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const ctx = { params: Promise.resolve({ id: trip }) };
    return method === 'GET' ? GET(req, ctx) : POST(req, ctx);
  };

  it('adds, validates, dedupes and lists (AC1–AC3)', async () => {
    expect((await call('GET', null)).status).toBe(401);
    expect((await call('GET', otherId)).status).toBe(404);
    const r = await call('POST', userId, { flightNumber: 'j2 8023', date: '2027-01-05' });
    expect(r.status).toBe(201);
    const { flight } = (await r.json()) as {
      flight: { number: string; stateText: string; id: string };
    };
    expect(flight).toMatchObject({ number: 'J2 8023', stateText: 'Gözlənilir' });
    expect(
      (await call('POST', userId, { flightNumber: 'J28023', date: '2027-01-05' })).status,
    ).toBe(409);
    const bad = await call('POST', userId, { flightNumber: 'x', date: '2027-01-20' });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({
      errors: { flightNumber: 'flight_invalid', date: 'date_invalid' },
    });
    for (const n of ['ZZ1', 'ZZ2', 'ZZ3', 'ZZ4', 'ZZ5'])
      expect((await call('POST', userId, { flightNumber: n, date: '2027-01-06' })).status).toBe(
        201,
      );
    const limit = await call('POST', userId, { flightNumber: 'ZZ6', date: '2027-01-06' });
    expect(limit.status).toBe(403);
    expect(await limit.json()).toMatchObject({ error: 'flight_limit', limit: 6 });
    const list = (await (await call('GET', userId)).json()) as {
      count: number;
      headline: string;
      flights: { number: string }[];
    };
    expect(list.count).toBe(6);
    expect(list.flights[0]?.number).toBe('J2 8023');
    expect(list.headline).toBe('6 uçuş');

    // PATCH / DELETE on /api/v1/flights/:id, owner only.
    const one = await import('../../../flights/[id]/route');
    const ctx = { params: Promise.resolve({ id: flight.id }) };
    const patch = (as: string, body: unknown) =>
      one.PATCH(
        new Request('https://x.test', {
          method: 'PATCH',
          headers: { authorization: `Bearer ${as}` },
          body: JSON.stringify(body),
        }),
        ctx,
      );
    expect((await patch(userId, { delayThreshold: 20 })).status).toBe(400);
    expect((await patch(otherId, { delayThreshold: 30 })).status).toBe(404);
    expect((await patch(userId, { delayThreshold: 30 })).status).toBe(200);
    const del = (as: string) =>
      one.DELETE(
        new Request('https://x.test', {
          method: 'DELETE',
          headers: { authorization: `Bearer ${as}` },
        }),
        ctx,
      );
    expect((await del(otherId)).status).toBe(404);
    expect((await del(userId)).status).toBe(204);
  });

  it('Duffel webhook: signature, unknown order, store once (AC9)', async () => {
    const { POST } = await import('../../../../webhooks/duffel/route');
    const send = (body: string, sig: string | null) =>
      POST(
        new Request('https://x.test/api/webhooks/duffel', {
          method: 'POST',
          headers: sig ? { 'x-duffel-signature': sig } : {},
          body,
        }),
      );
    const body = (order: string) =>
      JSON.stringify({
        data: {
          id: `wev_${stamp}`,
          type: 'order.airline_initiated_change_detected',
          object: { id: `aic_${stamp}`, order_id: order },
        },
      });
    expect((await send(body(orderId), null)).status).toBe(401);
    expect((await send(body(orderId), signDuffelWebhook(body(orderId), 'wrong'))).status).toBe(401);
    expect(
      (await send(body('mock_ord_unknown'), signDuffelWebhook(body('mock_ord_unknown'), SECRET)))
        .status,
    ).toBe(204);
    const ok = await send(body(orderId), signDuffelWebhook(body(orderId), SECRET));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ created: 1 });
    const again = await send(body(orderId), signDuffelWebhook(body(orderId), SECRET));
    expect(await again.json()).toMatchObject({ created: 0 });
    expect(await db.bookingChange.count({ where: { bookingId } })).toBe(1);

    // The trip shows the change (booking matches the trip by date + origin).
    const list = (await (await call('GET', userId)).json()) as {
      bookingChanges: { kind: string; title: string }[];
      headline: string;
      attention: boolean;
    };
    expect(list.bookingChanges[0]).toMatchObject({
      kind: 'cancellation',
      title: 'Aviaşirkət uçuşu ləğv etdi',
    });
    expect(list).toMatchObject({ headline: 'Dəyişiklik var', attention: true });
  });
});
