import { describe, expect, it, vi } from 'vitest';
import { MemoryCache, RedisCache, cached, parseTtl } from '../cache/cache';
import { RateLimiter } from '../cache/rate-limit';
import { MockVisaDataProvider, type VisaRuleRecord } from '../providers/visa-data';
import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import { buildAffiliateUrl } from './affiliate';
import {
  budgetSearchSchema,
  checkSearchDates,
  searchBudgetTrips,
  type BudgetSearchParams,
} from './budget-search';
import { addDays, nightsBetween, roomsFor } from './money';
import {
  MockFlightProvider,
  MockHotelProvider,
  TravelpayoutsFlightProvider,
  TravelpayoutsHotelProvider,
  createFlightProvider,
  createHotelProvider,
  type FlightProvider,
  type HotelProvider,
} from './providers';

const rule = (
  destinationCode: string,
  type: VisaRuleRecord['type'],
  maxStayDays: number | null = 90,
): VisaRuleRecord => ({
  passportCountryCode: 'AZ',
  destinationCode,
  type,
  maxStayDays,
  notes: null,
  evisaUrl: null,
  altEntry: null,
  sourceUrl: 'https://mfa.gov.az/en',
  lastVerifiedAt: new Date('2026-12-01'),
  verifiedBy: 'test',
});

const visa = new MockVisaDataProvider([
  rule('GE', 'visa_free', 360),
  rule('TR', 'visa_free', 90),
  rule('AE', 'evisa', 30),
  rule('DE', 'visa_required', null),
  rule('MV', 'visa_on_arrival', 3),
  rule('AZ', 'visa_free', null),
  rule('XX', 'visa_free', 30), // no airport known
]);

const params = (over: Partial<BudgetSearchParams> = {}): BudgetSearchParams => ({
  origin: 'BAK',
  departDate: '2027-03-01',
  returnDate: '2027-03-06',
  flexDays: 0,
  budget: 1000,
  travelers: 2,
  visaFilter: 'easy',
  ...over,
});

const fixedFlights = (prices: Record<string, number | null>): FlightProvider => ({
  name: 'fixed',
  cheapestByDay: async () => [],
  async cheapestRoundTrip(q) {
    const p = prices[q.destination];
    if (p === undefined) throw new Error('boom');
    if (p === null) return null;
    return {
      provider: 'fixed',
      origin: q.origin,
      destination: q.destination,
      departDate: q.departDate,
      returnDate: q.returnDate,
      pricePerPersonCents: p,
      currency: q.currency,
      airline: null,
      transfers: 0,
      bookingUrl: 'https://example.com/f',
    };
  },
});

const fixedHotels = (perRoomNight: number): HotelProvider => ({
  name: 'fixed',
  async stays(q) {
    const one = await this.cheapestStay(q);
    return one ? [one] : [];
  },
  async cheapestStay(q) {
    return {
      provider: 'fixed',
      name: 'H',
      stars: null,
      totalCents: perRoomNight * nightsBetween(q.checkIn, q.checkOut) * q.rooms,
      currency: q.currency,
      bookingUrl: 'https://example.com/h',
    };
  },
});

describe('money helpers', () => {
  it('counts nights and shifts dates across months', () => {
    expect(nightsBetween('2027-02-27', '2027-03-02')).toBe(3);
    expect(addDays('2027-12-30', 3)).toBe('2028-01-02');
  });
  it('puts two guests per room', () => {
    expect([1, 2, 3, 4, 5].map(roomsFor)).toEqual([1, 1, 2, 2, 3]);
  });
});

describe('budgetSearchSchema', () => {
  it('normalises and applies defaults', () => {
    const r = budgetSearchSchema.safeParse({
      origin: ' gyd ',
      departDate: '2027-03-01',
      returnDate: '2027-03-05',
      budget: '500',
    });
    expect(r.success && r.data).toMatchObject({
      origin: 'GYD',
      flexDays: 0,
      travelers: 1,
      visaFilter: 'easy',
      budget: 500,
    });
  });
  it.each([
    [{ origin: 'BA' }, 'origin_invalid'],
    [{ returnDate: '2027-03-01' }, 'return_before_depart'],
    [{ returnDate: '2027-04-15' }, 'trip_too_long'],
    [{ budget: '10' }, 'budget_min'],
    [{ departDate: '01/03/2027' }, 'date_invalid'],
  ])('rejects %o with %s', (over, code) => {
    const r = budgetSearchSchema.safeParse({
      origin: 'BAK',
      departDate: '2027-03-01',
      returnDate: '2027-03-05',
      budget: 500,
      ...over,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toContain(code);
  });
  it('checks dates against today', () => {
    expect(checkSearchDates(params(), '2027-03-02')).toBe('date_in_past');
    expect(checkSearchDates(params(), '2026-01-01')).toBe('date_too_far');
    expect(checkSearchDates(params(), '2027-01-01')).toBeNull();
  });
});

describe('searchBudgetTrips', () => {
  it('ranks eligible destinations by total cost with a correct breakdown', async () => {
    const res = await searchBudgetTrips('AZ', params(), {
      visa,
      flights: fixedFlights({ TBS: 10_000, IST: 15_000, DXB: 20_000, MLE: 30_000 }),
      hotels: fixedHotels(3_000),
    });
    // DE excluded (visa required), AZ excluded (home), XX excluded (no airport).
    expect(res.checked).toBe(4);
    const ge = res.options[0];
    expect(ge?.destinationCode).toBe('GE');
    expect(ge).toMatchObject({
      nights: 5,
      flightTotalCents: 20_000,
      hotelTotalCents: 15_000,
      totalCents: 35_000,
      perPersonCents: 17_500,
      withinBudget: true,
    });
    expect(res.options.map((o) => o.destinationCode)).toEqual(['GE', 'TR', 'AE', 'MV']);
    // MV allows 3 days; a 5-night trip exceeds it and is ranked last.
    expect(res.options.at(-1)).toMatchObject({ destinationCode: 'MV', exceedsMaxStay: true });
  });

  it('flags options over budget and respects the visa filter', async () => {
    const res = await searchBudgetTrips('AZ', params({ budget: 400, visaFilter: 'visa_free' }), {
      visa,
      flights: fixedFlights({ TBS: 10_000, IST: 15_000, MLE: 30_000 }),
      hotels: fixedHotels(3_000),
    });
    expect(res.options.map((o) => [o.destinationCode, o.withinBudget])).toEqual([
      ['GE', true],
      ['TR', false],
      ['MV', false],
    ]);
  });

  it('skips destinations without prices and survives provider errors', async () => {
    const onError = vi.fn();
    const res = await searchBudgetTrips('AZ', params(), {
      visa,
      flights: fixedFlights({ TBS: 10_000, IST: null /* no price */, MLE: 5_000 }), // DXB throws
      hotels: fixedHotels(1_000),
      onError,
    });
    expect(res.options.map((o) => o.destinationCode)).toEqual(['GE', 'MV']);
    expect(res.noPrice).toEqual(['TR']);
    expect(res.failed).toEqual(['AE']);
    expect(onError).toHaveBeenCalledWith('AE', expect.any(Error));
  });

  it('serves repeated searches from the cache', async () => {
    const flights = new MockFlightProvider();
    const spy = vi.spyOn(flights, 'cheapestRoundTrip');
    const cache = new MemoryCache();
    const deps = { visa, flights, hotels: new MockHotelProvider(), cache };
    const a = await searchBudgetTrips('AZ', params(), deps);
    const calls = spy.mock.calls.length;
    const b = await searchBudgetTrips('AZ', params(), deps);
    expect(spy.mock.calls.length).toBe(calls);
    expect(b.options).toEqual(a.options);
  });

  it('works end to end with the mock providers and flexible dates', async () => {
    const res = await searchBudgetTrips('AZ', params({ flexDays: 3 }), {
      visa,
      flights: new MockFlightProvider(),
      hotels: new MockHotelProvider(),
    });
    expect(res.options.length).toBe(4);
    for (const o of res.options) {
      expect(o.departDate >= '2027-03-01' && o.departDate <= '2027-03-04').toBe(true);
      expect(o.nights).toBe(5);
      expect(o.totalCents).toBe(o.flightTotalCents + o.hotelTotalCents);
    }
  });
});

describe('mock providers', () => {
  it('are deterministic and pick the cheapest day in the flex window', async () => {
    const f = new MockFlightProvider();
    const q = {
      origin: 'BAK',
      destination: 'TBS',
      departDate: '2027-03-01',
      returnDate: '2027-03-05',
      flexDays: 0,
      currency: 'USD',
    };
    const exact = await f.cheapestRoundTrip(q);
    expect(await f.cheapestRoundTrip(q)).toEqual(exact);
    const flex = await f.cheapestRoundTrip({ ...q, flexDays: 5 });
    expect(flex?.pricePerPersonCents).toBeLessThanOrEqual(exact?.pricePerPersonCents ?? 0);
  });
  it('mock hotel scales with nights and rooms; unknown country gives null', async () => {
    const h = new MockHotelProvider();
    const base = {
      city: 'TBS',
      countryCode: 'GE',
      checkIn: '2027-03-01',
      checkOut: '2027-03-03',
      guests: 2,
      rooms: 1,
      currency: 'USD',
    };
    const one = await h.cheapestStay(base);
    const two = await h.cheapestStay({ ...base, rooms: 2 });
    expect(two?.totalCents).toBe((one?.totalCents ?? 0) * 2);
    expect(await h.cheapestStay({ ...base, countryCode: 'ZZ' })).toBeNull();
  });
  it('factories pick mock by default and reject unknown names', () => {
    expect(createFlightProvider(undefined).name).toBe('mock');
    expect(createHotelProvider('mock').name).toBe('mock');
    expect(() => createFlightProvider('nope')).toThrow(/FLIGHT_PROVIDER/);
  });
});

describe('TravelpayoutsFlightProvider (mocked HTTP)', () => {
  const body = {
    success: true,
    data: [
      {
        origin: 'BAK',
        destination: 'TBS',
        price: 120,
        airline: 'J2',
        departure_at: '2027-03-02T07:00:00+04:00',
        return_at: '2027-03-06T09:00:00+04:00',
        transfers: 0,
        return_transfers: 1,
        link: '/search/BAK0203TBS06031?t=x',
      },
      {
        origin: 'BAK',
        destination: 'TBS',
        price: 90,
        departure_at: '2027-03-02T07:00:00+04:00',
        return_at: '2027-03-09T09:00:00+04:00',
        link: '/x',
      }, // wrong length
      {
        origin: 'BAK',
        destination: 'TBS',
        price: 80,
        departure_at: '2027-02-20T07:00:00+04:00',
        return_at: '2027-02-24T09:00:00+04:00',
      }, // outside window
      { origin: 'BAK', destination: 'TBS', price: 70, departure_at: '2027-03-02T07:00:00+04:00' }, // one way
    ],
  };

  it('requires a token', () => {
    expect(() => new TravelpayoutsFlightProvider('')).toThrow(ProviderNotConfiguredError);
  });

  it('sends the token in a header and returns the cheapest matching round trip', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => body }));
    const p = new TravelpayoutsFlightProvider('tok', fetchImpl);
    const q = await p.cheapestRoundTrip({
      origin: 'BAK',
      destination: 'TBS',
      departDate: '2027-03-01',
      returnDate: '2027-03-05',
      flexDays: 2,
      currency: 'USD',
    });
    expect(q).toMatchObject({
      pricePerPersonCents: 12_000,
      departDate: '2027-03-02',
      returnDate: '2027-03-06',
      airline: 'J2',
      transfers: 1,
      bookingUrl: 'https://www.aviasales.com/search/BAK0203TBS06031?t=x',
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toContain('departure_at=2027-03');
    expect(url).not.toContain('tok');
    expect(init.headers['X-Access-Token']).toBe('tok');
  });

  it('queries both months when the window crosses a month boundary', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    }));
    const p = new TravelpayoutsFlightProvider('tok', fetchImpl);
    expect(
      await p.cheapestRoundTrip({
        origin: 'BAK',
        destination: 'TBS',
        departDate: '2027-03-30',
        returnDate: '2027-04-03',
        flexDays: 3,
        currency: 'USD',
      }),
    ).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('throws on HTTP errors so the search can mark the destination as failed', async () => {
    const p = new TravelpayoutsFlightProvider('tok', async () => ({
      ok: false,
      status: 429,
      json: async () => ({}),
    }));
    await expect(
      p.cheapestRoundTrip({
        origin: 'BAK',
        destination: 'TBS',
        departDate: '2027-03-01',
        returnDate: '2027-03-05',
        flexDays: 0,
        currency: 'USD',
      }),
    ).rejects.toThrow(/429/);
  });

  it('hotel adapter is a stub until the endpoint is confirmed', async () => {
    expect(() => new TravelpayoutsHotelProvider('')).toThrow(ProviderNotConfiguredError);
    await expect(new TravelpayoutsHotelProvider('tok').cheapestStay({} as never)).rejects.toThrow(
      ProviderNotImplementedError,
    );
  });
});

describe('cache', () => {
  it('memory cache expires entries', async () => {
    let now = 0;
    const c = new MemoryCache(() => now);
    await c.set('k', { a: 1 }, 10);
    expect(await c.get('k')).toEqual({ a: 1 });
    now = 10_001;
    expect(await c.get('k')).toBeUndefined();
  });
  it('caches null results and ignores a broken cache', async () => {
    const c = new MemoryCache();
    const load = vi.fn(async () => null);
    await cached(c, 'n', 60, load);
    await cached(c, 'n', 60, load);
    expect(load).toHaveBeenCalledTimes(1);
    const broken = {
      get: async () => {
        throw new Error('down');
      },
      set: async () => {
        throw new Error('down');
      },
    };
    expect(await cached(broken, 'k', 60, async () => 5)).toBe(5);
  });
  it('redis cache prefixes keys and sets a TTL', async () => {
    const store = new Map<string, string>();
    const set = vi.fn(async (k: string, v: string) => {
      store.set(k, v);
      return 'OK';
    });
    const c = new RedisCache({ get: async (k) => store.get(k) ?? null, set });
    await c.set('a', [1], 30);
    expect(set).toHaveBeenCalledWith('travelapp:a', '[1]', 'EX', 30);
    expect(await c.get('a')).toEqual([1]);
  });
  it('parses the TTL env var', () => {
    expect(parseTtl(undefined)).toBe(3600);
    expect(parseTtl('120')).toBe(120);
    expect(parseTtl('abc')).toBe(3600);
  });
});

describe('RateLimiter', () => {
  it('never runs more than maxConcurrent tasks at once', async () => {
    const limiter = new RateLimiter(2);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    };
    await Promise.all(Array.from({ length: 8 }, () => limiter.run(task)));
    expect(peak).toBe(2);
  });
  it('spaces call starts by minIntervalMs', async () => {
    const waits: number[] = [];
    const limiter = new RateLimiter(
      5,
      100,
      () => 0,
      async (ms) => {
        waits.push(ms);
      },
    );
    await Promise.all([1, 2, 3].map(() => limiter.run(async () => 0)));
    expect(waits).toEqual([100, 200]);
  });
});

describe('buildAffiliateUrl', () => {
  it('adds the marker to partner links', () => {
    expect(
      buildAffiliateUrl('travelpayouts', 'https://www.aviasales.com/search/X?t=1', 'm123'),
    ).toBe('https://www.aviasales.com/search/X?t=1&marker=m123');
  });
  it.each([
    'https://evil.com/x',
    'http://www.aviasales.com/x',
    'javascript:alert(1)',
    'https://user:p@www.aviasales.com/',
    'not a url',
  ])('refuses %s', (url) => {
    expect(buildAffiliateUrl('travelpayouts', url, 'm')).toBeNull();
  });
  it('refuses unknown providers', () => {
    expect(buildAffiliateUrl('other', 'https://example.com/x')).toBeNull();
  });
});
