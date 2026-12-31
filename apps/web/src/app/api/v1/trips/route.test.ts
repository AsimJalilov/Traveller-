import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MockFlightProvider, MockHotelProvider, addDays } from '@travelapp/core';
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
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/lib/api', async () => {
  const { getPrisma } = await import('@travelapp/db');
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'en',
    apiBody: async (req: Request) => (await req.json().catch(() => null)) as unknown,
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      const user = id
        ? await getPrisma().user.findUnique({
            where: { id },
            include: { passports: { where: { isPrimary: true }, take: 1 } },
          })
        : null;
      return user ?? json({ error: 'unauthorized' }, { status: 401 });
    },
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({
    currency: 'AZN',
    converts: () => true,
    show: (c: number) => Math.round(c * 1.7),
  }),
}));
vi.mock('@/lib/search/search', async () => {
  const actual = await vi.importActual<typeof import('@/lib/search/search')>('@/lib/search/search');
  return {
    ...actual,
    providersInfo: () => ({
      flights: new MockFlightProvider(),
      hotels: new MockHotelProvider(),
      isMock: true,
    }),
  };
});

const list = await import('./route');
const one = await import('./[id]/route');
const transit = await import('./[id]/transit/route');

const today = new Date().toISOString().slice(0, 10);
const start = addDays(today, 20);

describe.skipIf(!hasDb)('/api/v1/trips', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  let a = '';
  let b = '';
  beforeAll(async () => {
    for (const tag of ['a', 'b']) {
      const u = await db.user.create({
        data: { email: `trip-api-${tag}-${Date.now()}@example.test`, homeAirport: 'GYD' },
      });
      users.push(u.id);
    }
    [a = '', b = ''] = users;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const req = (path: string, user: string | null, init: RequestInit = {}) =>
    new Request(`https://site.test/api/v1${path}`, {
      ...init,
      headers: { ...(user ? { authorization: `Bearer ${user}` } : {}) },
    });
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
  const post = (user: string | null, body: unknown) =>
    list.POST(req('/trips', user, { method: 'POST', body: JSON.stringify(body) }));

  it('401 without a token', async () => {
    expect((await list.GET(req('/trips', null))).status).toBe(401);
    expect((await one.GET(req('/trips/x', null), ctx('x'))).status).toBe(401);
  });

  it('creates, lists, reads, updates switches and notes, refuses others, deletes', async () => {
    const created = await post(a, {
      destinationCode: 'GE',
      startDate: start,
      endDate: addDays(start, 2),
      travelers: 2,
      style: 'standard',
      flightUrl: `/go?p=mock&k=flight&d=GE&u=${encodeURIComponent('https://example.com/f')}`,
      savedPriceCents: 25000,
      savedCurrency: 'AZN',
      notes: 'Pasport + adapter',
    });
    expect(created.status).toBe(201);
    const trip = (await created.json()) as {
      id: string;
      countdown: { kind: string; days: number };
    };
    expect(trip.countdown).toEqual({ kind: 'upcoming', days: 20 });

    // Same destination + dates: not saved twice.
    const again = await post(a, {
      destinationCode: 'GE',
      startDate: start,
      endDate: addDays(start, 2),
    });
    expect(again.status).toBe(200);
    expect(((await again.json()) as { id: string }).id).toBe(trip.id);

    const listed = (await (await list.GET(req('/trips', a))).json()) as {
      upcoming: { id: string }[];
      usage: { used: number; limit: number; full: boolean };
    };
    expect(listed.upcoming.map((t) => t.id)).toEqual([trip.id]);
    expect(listed.usage).toMatchObject({ used: 1, limit: 3, full: false });

    const detail = (await (await one.GET(req(`/trips/${trip.id}`, a), ctx(trip.id))).json()) as {
      notes: string;
      flightUrl: string;
      flightBought: boolean;
      estimate: { estimate: true; currency: string } | null;
      esim: { plans: unknown[] } | null;
      visa: { type: string | null };
    };
    expect(detail.notes).toBe('Pasport + adapter');
    expect(detail.flightUrl).toMatch(/^https:\/\/site\.test\/go\?/);
    expect(detail.flightBought).toBe(false);
    expect(detail.estimate).toMatchObject({ estimate: true, currency: 'AZN' });
    expect(detail.esim?.plans.length).toBeLessThanOrEqual(3);

    expect((await one.GET(req(`/trips/${trip.id}`, b), ctx(trip.id))).status).toBe(404);
    expect(
      (
        await one.PATCH(
          req(`/trips/${trip.id}`, b, { method: 'PATCH', body: '{"flightBought":true}' }),
          ctx(trip.id),
        )
      ).status,
    ).toBe(404);

    const patched = await one.PATCH(
      req(`/trips/${trip.id}`, a, {
        method: 'PATCH',
        body: JSON.stringify({ flightBought: true, priceEveryDays: 4, notes: 'Yeni' }),
      }),
      ctx(trip.id),
    );
    expect(patched.status).toBe(200);
    expect(await patched.json()).toMatchObject({
      flightBought: true,
      priceEveryDays: 4,
      notes: 'Yeni',
    });
    expect(
      (
        await one.PATCH(
          req(`/trips/${trip.id}`, a, { method: 'PATCH', body: '{"priceEveryDays":5}' }),
          ctx(trip.id),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await one.PATCH(
          req(`/trips/${trip.id}`, a, {
            method: 'PATCH',
            body: JSON.stringify({ notes: 'x'.repeat(1001) }),
          }),
          ctx(trip.id),
        )
      ).status,
    ).toBe(400);
    const raw = await db.trip.findUniqueOrThrow({ where: { id: trip.id } });
    expect(raw.notes).not.toContain('Yeni');

    expect((await one.DELETE(req(`/trips/${trip.id}`, b), ctx(trip.id))).status).toBe(404);
    expect((await one.DELETE(req(`/trips/${trip.id}`, a), ctx(trip.id))).status).toBe(204);
  });

  it('Tranzit: trip connections checked for the passport; held visas saved encrypted, validated, 404 for others', async () => {
    const created = (await (
      await post(a, {
        destinationCode: 'FR',
        startDate: addDays(start, 5),
        endDate: addDays(start, 9),
      })
    ).json()) as { id: string };
    await db.trip.update({ where: { id: created.id }, data: { transitAirports: ['IST'] } });
    const get = async (user: string) =>
      transit.GET(req(`/trips/${created.id}/transit`, user), ctx(created.id));
    expect((await get(b)).status).toBe(404);
    const r = (await (await get(a)).json()) as {
      held: unknown;
      hasConnections: boolean;
      rows: { airport: string; verdict: string }[];
      disclaimer: string;
    };
    expect(r.held).toBeNull();
    expect(r.hasConnections).toBe(true);
    expect(r.rows.map((x) => x.airport)).toContain('IST');
    expect(r.disclaimer.length).toBeGreaterThan(10);
    // AZ is visa-free in Türkiye (published visa rule): leaving the airport is fine, so "ok".
    expect(r.rows.find((x) => x.airport === 'IST')?.verdict).toBe('ok');

    const patch = (body: unknown) =>
      one.PATCH(
        req(`/trips/${created.id}`, a, { method: 'PATCH', body: JSON.stringify(body) }),
        ctx(created.id),
      );
    const bad = await patch({ transitHeldVisas: { visas: ['MARS'] } });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'held_visas_invalid' });
    const ok = await patch({
      transitHeldVisas: { visas: ['US', 'SCHENGEN', 'US'], residence: [] },
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({
      transitHeldVisas: { visas: ['SCHENGEN', 'US'], residence: [], none: false },
    });
    const raw = await db.trip.findUniqueOrThrow({ where: { id: created.id } });
    expect(raw.transitHeldVisas).toBeTruthy();
    expect(raw.transitHeldVisas).not.toContain('SCHENGEN');
    expect(((await (await get(a)).json()) as { held: unknown }).held).toEqual({
      visas: ['SCHENGEN', 'US'],
      residence: [],
      none: false,
    });
    expect((await patch({ transitHeldVisas: null })).status).toBe(200);
    expect(
      (await db.trip.findUniqueOrThrow({ where: { id: created.id } })).transitHeldVisas,
    ).toBeNull();
    await one.DELETE(req(`/trips/${created.id}`, a), ctx(created.id));
  });

  it('validates input and refuses the 4th upcoming trip on the free plan (403 trip_limit)', async () => {
    expect(
      (await post(b, { destinationCode: 'GE', startDate: start, endDate: addDays(start, 31) }))
        .status,
    ).toBe(400);
    expect(
      (
        await post(b, {
          destinationCode: 'GE',
          startDate: start,
          endDate: start,
          flightUrl: 'https://evil.test/',
        })
      ).status,
    ).toBe(400);
    for (let i = 0; i < 3; i++)
      expect(
        (
          await post(b, {
            destinationCode: 'TR',
            startDate: addDays(start, i),
            endDate: addDays(start, i),
          })
        ).status,
      ).toBe(201);
    const refused = await post(b, {
      destinationCode: 'TR',
      startDate: addDays(start, 5),
      endDate: addDays(start, 5),
    });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: 'trip_limit', limit: 3, premium: false });
    // A past trip does not count and stays listed.
    await db.trip.create({
      data: {
        userId: b,
        destinationCode: 'UZ',
        originAirport: 'GYD',
        startDate: new Date(`${addDays(today, -10)}T00:00:00Z`),
        endDate: new Date(`${addDays(today, -8)}T00:00:00Z`),
      },
    });
    const listed = (await (await list.GET(req('/trips', b))).json()) as {
      upcoming: unknown[];
      past: { countdown: { kind: string } }[];
      usage: { used: number; full: boolean };
    };
    expect(listed.upcoming).toHaveLength(3);
    expect(listed.past.map((p) => p.countdown.kind)).toEqual(['ended']);
    expect(listed.usage).toMatchObject({ used: 3, full: true });
  });
});
