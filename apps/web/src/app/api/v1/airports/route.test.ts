import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  MockCurrencyRateProvider,
  addDays,
  airportCreateSchema,
  offlinePackSchema,
} from '@travelapp/core';
import { airportRepo, createPrismaClient } from '@travelapp/db';
import { LOCALES } from '@travelapp/i18n';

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
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));
vi.mock('@/lib/auth/bearer', async () => {
  const { getPrisma } = await import('@travelapp/db');
  return {
    userFromBearer: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      return id
        ? getPrisma().user.findUnique({
            where: { id },
            include: { passports: { where: { isPrimary: true }, take: 1 } },
          })
        : null;
    },
  };
});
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

const list = await import('./route');
const one = await import('./[iata]/route');
const trip = await import('../trips/[id]/route');
const pack = await import('../trips/[id]/offline-pack/route');

const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });
const SRC = 'https://www.gov.uk/test-airport-api';
const PUB = 'QQE'; // published test airport
const DRAFT = 'QQF'; // draft test airport
const today = new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe.skipIf(!hasDb)('/api/v1/airports + trip airport picks', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let userId = '';
  let tripId = '';
  const codes = [PUB, DRAFT];
  const cleanup = async () => {
    await db.trip.deleteMany({ where: { userId } });
    await db.transitRule.deleteMany({ where: { airportCode: { in: codes } } });
    await db.airport.deleteMany({ where: { code: { in: codes } } });
  };
  const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
  const getOne = (code: string, user?: string) =>
    one.GET(
      new Request(`https://site.test/api/v1/airports/${code}?locale=en`, {
        headers: user ? { authorization: `Bearer ${user}` } : {},
      }),
      ctx({ iata: code }),
    );
  const patch = (body: unknown, locale = 'en') =>
    trip.PATCH(
      new Request(`https://site.test/api/v1/trips/${tripId}?locale=${locale}`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${userId}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      ctx({ id: tripId }),
    );

  beforeAll(async () => {
    userId = (
      await db.user.create({
        data: { email: `ap-api-${Date.now()}@example.test`, homeAirport: 'GYD', currency: 'AZN' },
      })
    ).id;
    await cleanup();
    for (const code of codes)
      await airportRepo.createAirport(
        db,
        airportCreateSchema.parse({
          code,
          cityCode: code,
          countryCode: 'TM',
          timeZone: 'Asia/Ashgabat',
          name: all(`Airport ${code}`),
          city: all(`City ${code}`),
          terminals: all('One terminal'),
          officialUrl: SRC,
          sourceUrl: SRC,
          adminNote: 'secret admin note',
          transport: [
            {
              kind: 'bus',
              title: all('Bus'),
              text: all('Every 30 min'),
              priceMin: '1',
              priceMax: '2',
              currency: 'USD',
              sourceUrl: SRC,
            },
          ],
        }),
        'admin@example.test',
      );
    // Transit lines come from published TransitRule rows (Tranzit engine), not the airport.
    await db.transitRule.create({
      data: {
        passportCountryCode: 'AZ',
        placeKind: 'airport',
        countryCode: 'TM',
        airportCode: PUB,
        scenario: 'airside',
        type: 'airside_ok',
        conditionsText: all('Stay airside'),
        sourceUrl: SRC,
        lastVerifiedAt: new Date(),
        verifiedBy: 'admin@example.test',
        verifiedByUserId: userId,
        adminNote: 'secret review note',
      },
    });
    const r = await airportRepo.publishAirport(db, PUB, 'admin@example.test');
    if (!r.ok) throw new Error(JSON.stringify(r));
    tripId = (
      await db.trip.create({
        data: {
          userId,
          destinationCode: 'GE',
          originAirport: 'GYD',
          startDate: day(addDays(today, 20)),
          endDate: day(addDays(today, 24)),
          travelers: 1,
        },
      })
    ).id;
  });
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('lists published airports only', async () => {
    const r = await list.GET(new Request('https://site.test/api/v1/airports?locale=en'));
    const body = (await r.json()) as { airports: { code: string }[] };
    const got = body.airports.map((a) => a.code);
    expect(got).toContain(PUB);
    expect(got).not.toContain(DRAFT);
  });

  it('404 for a draft or bad code; published card has no verification or admin fields', async () => {
    expect((await getOne(DRAFT)).status).toBe(404);
    expect((await getOne('XX1')).status).toBe(404);
    const r = await getOne(PUB.toLowerCase());
    expect(r.status).toBe(200);
    const body = (await r.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ code: PUB, passport: 'AZ' });
    expect(body.transit).toMatchObject({ kind: 'airside_ok' });
    const json = JSON.stringify(body);
    for (const k of [
      'lastVerifiedAt',
      'verifiedBy',
      'publishedBy',
      'adminNote',
      'reviewNote',
      'routeCheck',
      'secret',
    ])
      expect(json).not.toContain(k);
  });

  it('PATCH refuses an unknown, repeated, departure or 3rd change airport, with a message in every locale', async () => {
    for (const locale of LOCALES) {
      const r = await patch({ transitAirports: ['ZZY'] }, locale);
      expect(r.status).toBe(400);
      const body = (await r.json()) as { fields: string[]; message: string };
      expect(body.fields).toEqual(['transitAirports']);
      expect(body.message.length).toBeGreaterThan(3);
    }
    expect((await patch({ transitAirports: ['GYD'] })).status).toBe(400);
    expect((await patch({ transitAirports: [PUB, PUB] })).status).toBe(400);
    expect((await patch({ transitAirports: [PUB, DRAFT, 'IST'] })).status).toBe(400);
  });

  it('PATCH saves a change airport; the trip shows its card; pack v2 carries it, v1 does not', async () => {
    const r = await patch({ transitAirports: [PUB] });
    expect(r.status).toBe(200);
    const t = (await r.json()) as { transitAirports: string[]; airports: { code: string }[] };
    expect(t.transitAirports).toEqual([PUB]);
    expect(t.airports.map((a) => a.code)).toContain(PUB);

    const get = (q: string) =>
      pack.GET(
        new Request(`https://site.test/api/v1/trips/${tripId}/offline-pack?locale=en${q}`, {
          headers: { authorization: `Bearer ${userId}` },
        }),
        ctx({ id: tripId }),
      );
    const v2 = (await (await get('&version=2')).json()) as Record<string, unknown>;
    expect(offlinePackSchema.safeParse(v2).success).toBe(true);
    expect(v2.version).toBe(2);
    expect((v2.airports as { code: string }[]).map((a) => a.code)).toContain(PUB);
    const v1 = (await (await get('')).json()) as Record<string, unknown>;
    expect(v1.version).toBe(1);
    expect(v1.airports).toBeUndefined();
  });

  it('unpublished airports vanish from the trip (no broken card)', async () => {
    await airportRepo.unpublishAirport(db, PUB);
    expect((await getOne(PUB)).status).toBe(404);
    const r = await trip.GET(
      new Request(`https://site.test/api/v1/trips/${tripId}?locale=en`, {
        headers: { authorization: `Bearer ${userId}` },
      }),
      ctx({ id: tripId }),
    );
    const t = (await r.json()) as { airports: { code: string }[] };
    expect(t.airports.map((a) => a.code)).not.toContain(PUB);
  });
});
