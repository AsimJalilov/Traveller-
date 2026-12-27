import { describe, expect, it, vi } from 'vitest';
import { MemoryCache } from '../cache/cache';
import { MemoryCounterStore, type CounterStore } from '../cache/request-limit';
import {
  DRIVE_FIELD_MASK,
  GOOGLE_ROUTES_ENDPOINT,
  GoogleRoutesProvider,
  MockTransitRoutesProvider,
  TRANSIT_FIELD_MASK,
  buildRoutesRequest,
  createTransitRoutesProvider,
  liveRouteEndpoints,
  loadLiveRoutes,
  mapDriveResponse,
  mapTransitResponse,
  parseDurationSeconds,
  parseRoutesCacheSeconds,
  parseRoutesDailyCap,
  type TransitRoutesProvider,
} from './live-routes';

const Q = { origin: 'Istanbul Airport IST', destination: 'Istanbul city centre', language: 'az' };

const TRANSIT_JSON = {
  routes: [
    {
      duration: '4210s',
      distanceMeters: 41234,
      travelAdvisory: { transitFare: { currencyCode: 'TRY', units: '196', nanos: 500000000 } },
      localizedValues: {
        duration: { text: '1 saat 10 dəq' },
        transitFare: { text: '196,50 TRY' },
      },
      legs: [
        {
          steps: [
            { travelMode: 'WALK', staticDuration: '240s' },
            {
              travelMode: 'TRANSIT',
              staticDuration: '3600s',
              transitDetails: {
                stopDetails: {
                  departureStop: { name: 'İstanbul Havalimanı' },
                  arrivalStop: { name: 'Taksim' },
                },
                localizedValues: {
                  departureTime: { time: { text: '14:05' } },
                  arrivalTime: { time: { text: '15:05' } },
                },
                headsign: 'Taksim',
                stopCount: 5,
                transitLine: {
                  name: 'Havaist',
                  nameShort: 'HVİST-16',
                  color: '#0055aa',
                  textColor: '#ffffff',
                  agencies: [{ name: 'Havaist' }],
                  vehicle: { type: 'BUS', name: { text: 'Avtobus' } },
                },
              },
            },
            { travelMode: 'WALK', staticDuration: '120s' },
          ],
        },
      ],
    },
    // Walking only: skipped.
    { duration: '30000s', legs: [{ steps: [{ travelMode: 'WALK', staticDuration: '30000s' }] }] },
    {
      duration: '3000s',
      legs: [
        {
          steps: [
            {
              travelMode: 'TRANSIT',
              transitDetails: { transitLine: { nameShort: 'M11', vehicle: { type: 'SUBWAY' } } },
            },
          ],
        },
      ],
    },
    {
      duration: '3300s',
      legs: [{ steps: [{ travelMode: 'TRANSIT', transitDetails: { transitLine: {} } }] }],
    },
    {
      duration: '3400s',
      legs: [{ steps: [{ travelMode: 'TRANSIT', transitDetails: { transitLine: {} } }] }],
    },
  ],
};

const DRIVE_JSON = {
  routes: [
    {
      duration: '2700s',
      distanceMeters: 39800,
      localizedValues: { duration: { text: '45 dəq' }, distance: { text: '39,8 km' } },
    },
  ],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('request building', () => {
  it('builds a TRANSIT request with the key in a header, a small field mask and the language', () => {
    const r = buildRoutesRequest('TRANSIT', Q, 'k-123');
    expect(r.url).toBe(GOOGLE_ROUTES_ENDPOINT);
    expect(r.headers['X-Goog-Api-Key']).toBe('k-123');
    expect(r.headers['X-Goog-FieldMask']).toBe(TRANSIT_FIELD_MASK);
    expect(TRANSIT_FIELD_MASK).toContain('routes.legs.steps.transitDetails');
    expect(TRANSIT_FIELD_MASK).toContain('routes.travelAdvisory.transitFare');
    expect(TRANSIT_FIELD_MASK).not.toContain('*');
    expect(r.body).toMatchObject({
      origin: { address: Q.origin },
      destination: { address: Q.destination },
      travelMode: 'TRANSIT',
      languageCode: 'az',
      computeAlternativeRoutes: true,
    });
    expect(JSON.stringify(r.body)).not.toContain('k-123');
  });

  it('builds a traffic-unaware DRIVE request with its own mask', () => {
    const r = buildRoutesRequest('DRIVE', Q, 'k');
    expect(r.headers['X-Goog-FieldMask']).toBe(DRIVE_FIELD_MASK);
    expect(r.body.routingPreference).toBe('TRAFFIC_UNAWARE');
    expect(r.body.computeAlternativeRoutes).toBeUndefined();
  });

  it('makes English text endpoints and swaps them for from_city', () => {
    const s = {
      code: 'IST',
      name: { az: 'İstanbul Hava Limanı', en: 'Istanbul Airport' },
      city: { az: 'İstanbul', en: 'Istanbul' },
    };
    const centre = (c: string) => `${c} city centre`;
    expect(liveRouteEndpoints(s, 'to_city', centre)).toEqual({
      origin: 'Istanbul Airport IST',
      destination: 'Istanbul city centre',
    });
    expect(liveRouteEndpoints(s, 'from_city', centre)).toEqual({
      origin: 'Istanbul city centre',
      destination: 'Istanbul Airport IST',
    });
    expect(liveRouteEndpoints({ ...s, city: null }, 'to_city', centre)).toBeNull();
  });
});

describe('response mapping', () => {
  it('maps up to 3 transit options with lines, stops, times and the fare as Google gives it', () => {
    const out = mapTransitResponse(TRANSIT_JSON);
    expect(out).toHaveLength(3);
    const [first, second] = out;
    expect(first).toMatchObject({
      durationMin: 70,
      durationText: '1 saat 10 dəq',
      distanceKm: 41.2,
      walkMin: 6,
      fare: { text: '196,50 TRY', amount: 196.5, currency: 'TRY' },
    });
    expect(first?.lines[0]).toMatchObject({
      kind: 'bus',
      vehicleName: 'Avtobus',
      shortName: 'HVİST-16',
      name: 'Havaist',
      headsign: 'Taksim',
      agency: 'Havaist',
      departureStop: 'İstanbul Havalimanı',
      arrivalStop: 'Taksim',
      stopCount: 5,
      departureTime: '14:05',
      arrivalTime: '15:05',
    });
    expect(second?.lines[0]?.kind).toBe('metro');
    expect(second?.fare).toBeNull();
  });

  it('copes with empty or odd payloads', () => {
    expect(mapTransitResponse({})).toEqual([]);
    expect(mapTransitResponse(null)).toEqual([]);
    expect(mapTransitResponse({ routes: [{ duration: 'x' }] })).toEqual([]);
    expect(mapDriveResponse({})).toBeNull();
    expect(parseDurationSeconds('12.5s')).toBe(12.5);
    expect(parseDurationSeconds(12)).toBeNull();
  });

  it('maps the drive time and distance', () => {
    expect(mapDriveResponse(DRIVE_JSON)).toEqual({
      durationMin: 45,
      durationText: '45 dəq',
      distanceKm: 39.8,
      distanceText: '39,8 km',
    });
  });
});

describe('GoogleRoutesProvider (mocked fetch)', () => {
  it('sends a TRANSIT and a DRIVE request and maps both', async () => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { travelMode: string };
      return jsonResponse(body.travelMode === 'TRANSIT' ? TRANSIT_JSON : DRIVE_JSON);
    });
    const p = new GoogleRoutesProvider('key', fetchImpl);
    const r = await p.routes(Q);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('key');
    expect(r.options).toHaveLength(3);
    expect(r.drive?.durationMin).toBe(45);
  });

  it('retries once in English when Google refuses the language', async () => {
    const langs: string[] = [];
    const fetchImpl = vi.fn(async (_u: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { languageCode: string; travelMode: string };
      langs.push(`${body.travelMode}:${body.languageCode}`);
      if (body.languageCode === 'az')
        return jsonResponse({ error: { message: 'Unsupported language code' } }, 400);
      return jsonResponse(body.travelMode === 'TRANSIT' ? TRANSIT_JSON : DRIVE_JSON);
    });
    const r = await new GoogleRoutesProvider('key', fetchImpl).routes(Q);
    expect(langs.sort()).toEqual(['DRIVE:az', 'DRIVE:en', 'TRANSIT:az', 'TRANSIT:en']);
    expect(r.options.length).toBeGreaterThan(0);
  });

  it('keeps the drive time when transit fails, and throws when both fail', async () => {
    const half = vi.fn(async (_u: string, init: RequestInit) =>
      String(init.body).includes('TRANSIT') ? jsonResponse({}, 500) : jsonResponse(DRIVE_JSON),
    );
    const r = await new GoogleRoutesProvider('key', half).routes(Q);
    expect(r.options).toEqual([]);
    expect(r.drive?.durationMin).toBe(45);
    const down = vi.fn(async () => jsonResponse({}, 403));
    await expect(new GoogleRoutesProvider('key', down).routes(Q)).rejects.toThrow(/403/);
  });

  it('needs a key', () => {
    expect(() => new GoogleRoutesProvider(undefined)).toThrow(/GOOGLE_MAPS_API_KEY/);
  });
});

describe('factory', () => {
  it('is off by default (free: no paid Routes API unless explicitly enabled)', () => {
    expect(createTransitRoutesProvider({})).toBeNull();
    expect(createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: '' })).toBeNull();
    expect(createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: ' off ' })).toBeNull();
    // A key alone does not turn the paid API on.
    expect(createTransitRoutesProvider({ GOOGLE_MAPS_API_KEY: 'k' })).toBeNull();
    expect(
      createTransitRoutesProvider({ NODE_ENV: 'production', ALLOW_MOCK_ROUTES: '1' }),
    ).toBeNull();
    expect(
      createTransitRoutesProvider({ GOOGLE_MAPS_API_KEY: 'k', TRANSIT_ROUTES_PROVIDER: 'off' }),
    ).toBeNull();
  });

  it('google needs a key; mock only outside production or with ALLOW_MOCK_ROUTES=1', () => {
    expect(
      createTransitRoutesProvider({ GOOGLE_MAPS_API_KEY: 'k', TRANSIT_ROUTES_PROVIDER: 'google' })
        ?.name,
    ).toBe('google');
    expect(createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: 'google' })).toBeNull();
    expect(createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: 'mock' })?.name).toBe('mock');
    expect(
      createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: 'mock', NODE_ENV: 'production' }),
    ).toBeNull();
    expect(
      createTransitRoutesProvider({
        TRANSIT_ROUTES_PROVIDER: 'mock',
        NODE_ENV: 'production',
        ALLOW_MOCK_ROUTES: '1',
      })?.name,
    ).toBe('mock');
    expect(() => createTransitRoutesProvider({ TRANSIT_ROUTES_PROVIDER: 'x' })).toThrow();
  });

  it('parses cache seconds (1 h default, max 24 h) and the daily cap (500 default)', () => {
    expect(parseRoutesCacheSeconds(undefined)).toBe(3600);
    expect(parseRoutesCacheSeconds('')).toBe(3600);
    expect(parseRoutesCacheSeconds('600')).toBe(600);
    expect(parseRoutesCacheSeconds('999999')).toBe(86_400);
    expect(parseRoutesCacheSeconds('-5')).toBe(0);
    expect(parseRoutesCacheSeconds('abc')).toBe(3600);
    expect(parseRoutesDailyCap(undefined)).toBe(500);
    expect(parseRoutesDailyCap('20')).toBe(20);
    expect(parseRoutesDailyCap('-1')).toBe(500);
  });
});

describe('mock provider', () => {
  it('is deterministic and realistic', async () => {
    const p = new MockTransitRoutesProvider();
    const a = await p.routes(Q);
    const b = await p.routes(Q);
    expect(a).toEqual(b);
    expect(a.options).toHaveLength(3);
    for (const o of a.options) {
      expect(o.durationMin).toBeGreaterThan(10);
      expect(o.lines.length).toBeGreaterThan(0);
      expect(o.lines[0]?.departureTime).toMatch(/^\d\d:\d\d$/);
    }
    expect(a.drive?.durationMin).toBeGreaterThan(10);
  });
});

describe('loadLiveRoutes (cache + daily cap)', () => {
  const google = (impl?: () => Promise<{ options: never[]; drive: null }>) => {
    const routes = vi.fn(
      impl ?? (async () => new MockTransitRoutesProvider().routes(Q)),
    ) as unknown as TransitRoutesProvider['routes'];
    const p: TransitRoutesProvider = { name: 'google', requestsPerLookup: 2, routes };
    return { p, routes: routes as unknown as ReturnType<typeof vi.fn> };
  };
  const now = () => Date.parse('2026-12-27T10:00:00Z');

  it('caches a result and does not spend the cap on a hit', async () => {
    const cache = new MemoryCache(now);
    const counter = new MemoryCounterStore(now);
    const { p, routes } = google();
    const args = { provider: p, query: Q, cache, cacheSeconds: 3600, counter, dailyCap: 10, now };
    const one = await loadLiveRoutes(args);
    const two = await loadLiveRoutes(args);
    expect(one).toMatchObject({ status: 'ok', cached: false });
    expect(two).toMatchObject({ status: 'ok', cached: true });
    expect(routes).toHaveBeenCalledTimes(1);
    expect(await counter.incr('google-routes-day:2026-12-27', 60)).toBe(3);
  });

  it('does not cache with 0 seconds', async () => {
    const cache = new MemoryCache(now);
    const { p, routes } = google();
    const args = {
      provider: p,
      query: Q,
      cache,
      cacheSeconds: 0,
      counter: new MemoryCounterStore(now),
      dailyCap: 10,
      now,
    };
    await loadLiveRoutes(args);
    await loadLiveRoutes(args);
    expect(routes).toHaveBeenCalledTimes(2);
  });

  it('hides the block once the daily cap is reached (2 requests per lookup)', async () => {
    const counter = new MemoryCounterStore(now);
    const { p, routes } = google();
    const args = { provider: p, query: Q, cacheSeconds: 0, counter, dailyCap: 4, now };
    expect((await loadLiveRoutes(args)).status).toBe('ok');
    expect((await loadLiveRoutes(args)).status).toBe('ok');
    expect(await loadLiveRoutes(args)).toEqual({ status: 'unavailable', reason: 'cap' });
    expect(routes).toHaveBeenCalledTimes(2);
    expect(await loadLiveRoutes({ ...args, dailyCap: 0 })).toEqual({
      status: 'unavailable',
      reason: 'cap',
    });
  });

  it('fails closed when the counter store is down', async () => {
    const broken: CounterStore = { incr: async () => Promise.reject(new Error('down')) };
    const { p, routes } = google();
    const r = await loadLiveRoutes({
      provider: p,
      query: Q,
      cacheSeconds: 0,
      counter: broken,
      dailyCap: 100,
    });
    expect(r).toEqual({ status: 'unavailable', reason: 'counter' });
    expect(routes).not.toHaveBeenCalled();
  });

  it('the mock never spends the cap; empty results say "empty"', async () => {
    const broken: CounterStore = { incr: async () => Promise.reject(new Error('down')) };
    const r = await loadLiveRoutes({
      provider: new MockTransitRoutesProvider(),
      query: Q,
      cacheSeconds: 0,
      counter: broken,
      dailyCap: 0,
    });
    expect(r.status).toBe('ok');
    const { p } = google(async () => ({ options: [], drive: null }));
    const e = await loadLiveRoutes({
      provider: p,
      query: Q,
      cacheSeconds: 0,
      counter: new MemoryCounterStore(),
      dailyCap: 10,
    });
    expect(e.status).toBe('empty');
  });

  it('passes provider errors through', async () => {
    const { p } = google(async () => Promise.reject(new Error('boom')));
    await expect(
      loadLiveRoutes({
        provider: p,
        query: Q,
        cacheSeconds: 0,
        counter: new MemoryCounterStore(),
        dailyCap: 10,
      }),
    ).rejects.toThrow('boom');
  });
});
