import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleRoutesProvider, MemoryCounterStore, airportCreateSchema } from '@travelapp/core';
import { airportRepo, createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

const limits = vi.hoisted(() => ({ allow: true, subjects: [] as string[] }));
const counters = vi.hoisted(() => ({ store: undefined as unknown }));

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '9.9.9.9',
  withinLimit: async (rule: { name: string }, subject: string) => {
    if (rule.name === 'live-routes') limits.subjects.push(subject);
    return rule.name === 'live-routes' ? limits.allow : true;
  },
  counterStore: () => counters.store,
}));
vi.mock('@/lib/auth/bearer', () => ({ userFromBearer: async () => null }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));

delete process.env.GOOGLE_MAPS_API_KEY;
process.env.TRANSIT_ROUTES_PROVIDER = 'mock';

const route = await import('./route');
const lib = await import('@/lib/live-routes');

const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });
const SRC = 'https://www.gov.uk/test-airport-routes';
const PUB = 'QQG';
const DRAFT = 'QQH';

const ctx = (iata: string) => ({ params: Promise.resolve({ iata }) }) as never;
const get = (code: string, q = 'locale=az') =>
  route.GET(new Request(`https://site.test/api/v1/airports/${code}/routes?${q}`), ctx(code));

describe.skipIf(!hasDb)('GET /api/v1/airports/[iata]/routes', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const codes = [PUB, DRAFT];

  beforeAll(async () => {
    await db.airport.deleteMany({ where: { code: { in: codes } } });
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
          officialUrl: SRC,
          sourceUrl: SRC,
          transport: [],
        }),
        'admin@example.test',
      );
    const r = await airportRepo.publishAirport(db, PUB, 'admin@example.test');
    if (!r.ok) throw new Error(JSON.stringify(r));
  });
  beforeEach(() => {
    limits.allow = true;
    limits.subjects = [];
    counters.store = new MemoryCounterStore();
    delete process.env.GOOGLE_ROUTES_DAILY_CAP;
  });
  afterAll(async () => {
    await db.airport.deleteMany({ where: { code: { in: codes } } });
    await db.$disconnect();
  });

  it('answers ≤ 3 mock options + drive time for a published airport (no key, not production)', async () => {
    const r = await get(PUB, 'locale=ru&dir=to_city');
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      status: string;
      source: string;
      attribution: string;
      direction: string;
      options: { durationMin: number; lines: unknown[] }[];
      drive: { durationMin: number } | null;
      mapsUrl: string;
    };
    expect(body).toMatchObject({
      status: 'ok',
      source: 'mock',
      attribution: 'Google Maps',
      direction: 'to_city',
    });
    expect(body.options.length).toBeGreaterThan(0);
    expect(body.options.length).toBeLessThanOrEqual(3);
    expect(body.drive?.durationMin).toBeGreaterThan(0);
    const maps = new URL(body.mapsUrl);
    expect(maps.searchParams.get('origin')).toContain(PUB);
    expect(maps.searchParams.get('destination')).toContain(`City ${PUB} ru`);
    expect(maps.searchParams.has('key')).toBe(false);
    expect(limits.subjects).toEqual(['ip:9.9.9.9']);
  });

  it('from_city reverses the pair', async () => {
    const body = (await (await get(PUB, 'locale=en&dir=from_city')).json()) as {
      direction: string;
      mapsUrl: string;
    };
    expect(body.direction).toBe('from_city');
    expect(new URL(body.mapsUrl).searchParams.get('destination')).toContain(PUB);
  });

  it('404 for a draft, an unknown or a bad code', async () => {
    expect((await get(DRAFT)).status).toBe(404);
    expect((await get('QQZ')).status).toBe(404);
    expect((await get('12')).status).toBe(404);
  });

  it('429 when the per-IP limit is spent', async () => {
    limits.allow = false;
    const r = await get(PUB);
    expect(r.status).toBe(429);
  });

  it('Google: English endpoints, user language, mapped result; daily cap hides the block', async () => {
    process.env.GOOGLE_ROUTES_DAILY_CAP = '2';
    const bodies: { origin: { address: string }; languageCode: string; travelMode: string }[] = [];
    const fetchImpl = vi.fn(async (_u: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)) as (typeof bodies)[number];
      bodies.push(b);
      return new Response(
        JSON.stringify(
          b.travelMode === 'DRIVE'
            ? { routes: [{ duration: '1800s', distanceMeters: 20000 }] }
            : {
                routes: [
                  {
                    duration: '3000s',
                    legs: [
                      {
                        steps: [
                          {
                            travelMode: 'TRANSIT',
                            transitDetails: {
                              transitLine: { nameShort: 'A1', vehicle: { type: 'BUS' } },
                            },
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
        ),
        { status: 200 },
      );
    });
    const provider = new GoogleRoutesProvider('test-key', fetchImpl);
    const one = await lib.airportLiveRoutes(
      PUB,
      { locale: 'az', direction: 'to_city' },
      { provider },
    );
    expect(one).toMatchObject({ status: 'ok', source: 'google', drive: { durationMin: 30 } });
    expect(bodies.map((b) => b.languageCode)).toEqual(['az', 'az']);
    expect(bodies[0]?.origin.address).toBe(`Airport ${PUB} en`);
    const two = await lib.airportLiveRoutes(
      PUB,
      { locale: 'az', direction: 'to_city' },
      { provider },
    );
    expect(two).toEqual({ status: 'unavailable' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('no provider (production without a key) → unavailable', async () => {
    expect(
      await lib.airportLiveRoutes(PUB, { locale: 'az', direction: 'to_city' }, { provider: null }),
    ).toEqual({ status: 'unavailable' });
  });

  it('Google down → 502 from the route is the caller’s retry state (lib throws)', async () => {
    const provider = new GoogleRoutesProvider('k', async () => new Response('{}', { status: 500 }));
    await expect(
      lib.airportLiveRoutes(PUB, { locale: 'az', direction: 'to_city' }, { provider }),
    ).rejects.toThrow(/500/);
  });
});
