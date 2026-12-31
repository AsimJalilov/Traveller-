import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  MockCurrencyRateProvider,
  MockFlightProvider,
  MockHotelProvider,
  addDays,
  offlinePackV1Schema,
} from '@travelapp/core';
import { createPrismaClient, expenseRepo } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;
const limit = { allow: true };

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
  withinLimit: async () => limit.allow,
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/currency', () => ({
  displayCurrency: (c: string | null) => c ?? 'AZN',
  currentRates: async () => new MockCurrencyRateProvider().rates('2026-12-27'),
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

const route = await import('./route');

const today = new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe.skipIf(!hasDb)('GET /api/v1/trips/:id/offline-pack', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now();
  const ids = { owner: '', other: '', premium: '' };
  const trips = { ledger: '', plain: '', ended: '' };
  const req = (user: string | null) =>
    new Request('https://site.test/api/v1/trips/x/offline-pack', {
      headers: user ? { authorization: `Bearer ${user}` } : {},
    });
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
  const get = (user: string | null, id: string) => route.GET(req(user), ctx(id));

  beforeAll(async () => {
    for (const k of ['owner', 'other', 'premium'] as const) {
      const u = await db.user.create({
        data: {
          email: `offline-pack-${k}-${tag}@example.test`,
          displayName: k === 'owner' ? 'Nigar' : 'Other',
          homeAirport: 'GYD',
          currency: 'AZN',
        },
      });
      ids[k] = u.id;
    }
    const mk = async (userId: string, start: string, end: string) =>
      (
        await db.trip.create({
          data: {
            userId,
            destinationCode: 'GE',
            originAirport: 'GYD',
            startDate: day(start),
            endDate: day(end),
            travelers: 2,
            flightBought: true,
          },
        })
      ).id;
    trips.ledger = await mk(ids.owner, addDays(today, 10), addDays(today, 14));
    trips.plain = await mk(ids.owner, addDays(today, 30), addDays(today, 33));
    trips.ended = await mk(ids.owner, addDays(today, -9), addDays(today, -2));
    // Notes are encrypted by the repo, so set them through it.
    const { tripRepo } = await import('@travelapp/db');
    await tripRepo.setTripNotes(db, ids.owner, trips.ledger, 'Pasport çantada');

    const ledgerId = await expenseRepo.createLedger(
      db,
      ids.owner,
      { tripId: trips.ledger },
      'AZN',
      'Nigar',
    );
    if (!ledgerId) throw new Error('no ledger');
    const friend = await expenseRepo.addNameParticipant(db, ledgerId, ids.owner, 'Leyla');
    if (!friend.ok) throw new Error('no friend');
    const ctxL = await expenseRepo.getLedger(db, ledgerId, ids.owner);
    const me = ctxL?.me?.id ?? '';
    const r = await expenseRepo.addExpense(
      db,
      ledgerId,
      ids.owner,
      {
        payerId: friend.id,
        amount: '36.80',
        currency: 'AZN',
        category: 'food',
        spentOn: today,
        description: 'Khinkali secret',
        splitMode: 'equal',
        participantIds: [me, friend.id],
      },
      {
        convert: async (amount) => ({
          tripAmountCents: amount,
          rateMicros: 1_000_000,
          rateDate: today,
          rateSource: 'same',
        }),
      },
    );
    if (!r.ok) throw new Error(`expense: ${JSON.stringify(r)}`);
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  it('401 without a token; 404 for another user or a missing trip', async () => {
    expect((await get(null, trips.plain)).status).toBe(401);
    expect((await get(ids.other, trips.plain)).status).toBe(404);
    expect((await get(ids.owner, 'missing')).status).toBe(404);
  });

  it('409 trip_ended for an ended trip', async () => {
    const r = await get(ids.owner, trips.ended);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'trip_ended' });
  });

  it('429 when the limit is spent', async () => {
    limit.allow = false;
    try {
      const r = await get(ids.owner, trips.plain);
      expect(r.status).toBe(429);
    } finally {
      limit.allow = true;
    }
  });

  it('owner gets version 1 with only the spec fields, notes decrypted, expense balances only', async () => {
    const r = await get(ids.owner, trips.ledger);
    expect(r.status).toBe(200);
    const pack = (await r.json()) as Record<string, unknown>;
    // Strict schema: no field beyond the spec.
    expect(offlinePackV1Schema.safeParse(pack).success).toBe(true);
    const json = JSON.stringify(pack);
    for (const k of [
      'lastVerifiedAt',
      'stale',
      'freshness',
      'esim',
      'insurance',
      'tours',
      'buyAdvice',
    ])
      expect(json).not.toContain(`"${k}"`);
    expect(json).not.toContain('Khinkali secret');
    expect(json).not.toContain(ids.owner);
    expect(json).not.toContain('@example.test');
    const p = offlinePackV1Schema.parse(pack);
    expect(p).toMatchObject({
      version: 1,
      tripId: trips.ledger,
      locale: 'en',
      notes: 'Pasport çantada',
      flightHotel: { flightBought: true, hotelBooked: false },
      trip: { startDate: addDays(today, 10), endDate: addDays(today, 14), travelers: 2 },
    });
    expect(p.userKey).toMatch(/^[0-9a-f]{64}$/);
    expect(p.expenses).toMatchObject({ currency: 'AZN', count: 1, totalCents: 3680 });
    expect(p.expenses?.me?.direction).toBe('owes');
    expect(p.expenses?.transfers).toHaveLength(1);
    expect(p.expenses?.balances.map((b) => b.name).sort()).toEqual(['Leyla', 'Nigar']);
  });

  it('a trip without a ledger has expenses: null; free and Premium both get packs', async () => {
    const r = await get(ids.owner, trips.plain);
    expect(r.status).toBe(200);
    expect(offlinePackV1Schema.parse(await r.json()).expenses).toBeNull();
    await db.subscription.create({
      data: {
        userId: ids.premium,
        provider: 'mock',
        externalId: `offline-pack-${tag}`,
        period: 'monthly',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 86_400_000),
      },
    });
    const { billingRepo } = await import('@travelapp/db');
    expect((await billingRepo.entitlements(db, ids.premium)).premium).toBe(true);
    const t = await db.trip.create({
      data: {
        userId: ids.premium,
        destinationCode: 'TR',
        originAirport: 'GYD',
        startDate: day(addDays(today, 5)),
        endDate: day(addDays(today, 7)),
      },
    });
    expect((await get(ids.premium, t.id)).status).toBe(200);
  });
});
