import { describe, expect, it } from 'vitest';
import { MemoryCache } from '../cache/cache';
import { ProviderNotImplementedError } from '../providers/errors';
import {
  STYLE_FACTORS,
  TRAVEL_STYLES,
  dailyCostsCents,
  estimateSchema,
  estimateTrip,
  pickHotelForStyle,
  type EstimateParams,
} from './estimate';
import { addDays } from './money';
import {
  MockFlightProvider,
  MockHotelProvider,
  TravelpayoutsHotelProvider,
  type FlightProvider,
  type HotelProvider,
  type HotelQuote,
} from './providers';

const TODAY = '2026-12-25';
const hotelQuery = {
  city: 'TBS',
  countryCode: 'GE',
  checkIn: '2027-03-01',
  checkOut: '2027-03-05',
  guests: 2,
  rooms: 1,
  currency: 'USD',
};

const quote = (totalCents: number, stars: number | null, name = `H${totalCents}`): HotelQuote => ({
  provider: 'test',
  name,
  stars,
  totalCents,
  currency: 'USD',
  bookingUrl: 'https://example.com/h',
});

describe('style factors', () => {
  it('are budget ×1, standard ×2, comfort ×3 in that order', () => {
    expect(TRAVEL_STYLES).toEqual(['budget', 'standard', 'comfort']);
    expect(STYLE_FACTORS).toEqual({ budget: 1, standard: 2, comfort: 3 });
  });
  it('multiply daily costs by days and travellers', () => {
    expect(dailyCostsCents(40, 'budget', 5, 2)).toBe(40_000);
    expect(dailyCostsCents(40, 'standard', 5, 2)).toBe(80_000);
    expect(dailyCostsCents(40, 'comfort', 5, 2)).toBe(120_000);
  });
});

describe('pickHotelForStyle', () => {
  it('uses star ratings on the mock list (2★ … 5★)', async () => {
    const list = await new MockHotelProvider().stays(hotelQuery);
    expect(list.map((h) => h.stars)).toEqual([2, 3, 4, 5]);
    expect(pickHotelForStyle(list, 'budget')).toMatchObject({
      tier: 'cheapest',
      quote: { stars: 2 },
    });
    expect(pickHotelForStyle(list, 'standard')).toMatchObject({
      tier: 'stars',
      quote: { stars: 3 },
    });
    expect(pickHotelForStyle(list, 'comfort')).toMatchObject({
      tier: 'stars',
      quote: { stars: 4 },
    });
  });
  it('comfort takes the cheaper of 4★ and 5★', () => {
    const r = pickHotelForStyle([quote(100, 2), quote(500, 4), quote(400, 5)], 'comfort');
    expect(r?.quote.stars).toBe(5);
  });
  it('falls back to median / 80th percentile price without stars', () => {
    const list = [
      quote(500, null),
      quote(100, null),
      quote(300, null),
      quote(200, null),
      quote(400, null),
    ];
    expect(pickHotelForStyle(list, 'budget')).toMatchObject({
      tier: 'cheapest',
      quote: { totalCents: 100 },
    });
    expect(pickHotelForStyle(list, 'standard')).toMatchObject({
      tier: 'price_position',
      quote: { totalCents: 300 },
    });
    expect(pickHotelForStyle(list, 'comfort')).toMatchObject({
      tier: 'price_position',
      quote: { totalCents: 400 },
    });
  });
  it('returns null for an empty list', () => {
    expect(pickHotelForStyle([], 'standard')).toBeNull();
  });
});

describe('estimateSchema', () => {
  const schema = estimateSchema(TODAY);
  const ok = { days: 5, travelers: 1, style: 'budget', startDate: TODAY };
  const code = (v: Record<string, unknown>) => {
    const r = schema.safeParse(v);
    return r.success ? null : r.error.issues[0]?.message;
  };
  it('rejects out-of-range days, travellers, unknown style and past dates', () => {
    expect(code({ ...ok, days: 0 })).toBe('days_invalid');
    expect(code({ ...ok, days: 31 })).toBe('days_invalid');
    expect(code({ ...ok, travelers: 0 })).toBe('travelers_invalid');
    expect(code({ ...ok, travelers: 10 })).toBe('travelers_invalid');
    expect(code({ ...ok, style: 'luxury' })).toBe('style_invalid');
    expect(code({ ...ok, startDate: addDays(TODAY, -1) })).toBe('date_in_past');
    expect(code({ ...ok, startDate: '2027-02-30' })).toBe('date_invalid');
  });
  it('accepts today and a date two years ahead; fills defaults', () => {
    expect(code(ok)).toBeNull();
    expect(code({ ...ok, startDate: addDays(TODAY, 730) })).toBeNull();
    expect(schema.parse({ startDate: TODAY })).toEqual({
      days: 5,
      travelers: 1,
      style: 'budget',
      startDate: TODAY,
    });
  });
});

describe('estimateTrip', () => {
  const input = (over: Partial<EstimateParams> = {}) => ({
    days: 5,
    travelers: 2,
    style: 'budget' as const,
    startDate: '2027-03-01',
    avgDailyUsd: 40,
    ...over,
  });
  const deps = { flights: new MockFlightProvider(), hotels: new MockHotelProvider(), today: TODAY };

  it('adds flight × travellers, the style hotel and daily costs', async () => {
    const r = await estimateTrip('GE', 'GYD', input(), deps);
    expect(r.endDate).toBe('2027-03-05');
    expect(r.nights).toBe(4);
    expect(r.flight?.quote.departDate).toBe('2027-03-01');
    expect(r.flight?.quote.returnDate).toBe('2027-03-05');
    expect(r.flight?.totalCents).toBe((r.flight?.quote.pricePerPersonCents ?? 0) * 2);
    expect(r.hotel).toMatchObject({ tier: 'cheapest', quote: { stars: 2 } });
    expect(r.dailyCents).toBe(40_000);
    expect(r.totalCents).toBe((r.flight?.totalCents ?? 0) + (r.hotel?.totalCents ?? 0) + 40_000);
    expect(r.perPersonCents).toBe(Math.ceil(r.totalCents / 2));
    expect(r.missing).toEqual([]);
  });

  it('style raises daily costs ×1 → ×2 → ×3 and changes the hotel', async () => {
    const [b, s, c] = await Promise.all(
      TRAVEL_STYLES.map((style) => estimateTrip('GE', 'GYD', input({ style }), deps)),
    );
    expect([b?.dailyCents, s?.dailyCents, c?.dailyCents]).toEqual([40_000, 80_000, 120_000]);
    expect([b?.hotel?.quote.stars, s?.hotel?.quote.stars, c?.hotel?.quote.stars]).toEqual([
      2, 3, 4,
    ]);
    expect(b?.flight?.totalCents).toBe(c?.flight?.totalCents);
  });

  it('7 days gives 6 hotel nights; 1 day still books 1 night', async () => {
    expect((await estimateTrip('GE', 'GYD', input({ days: 7 }), deps)).nights).toBe(6);
    expect((await estimateTrip('GE', 'GYD', input({ days: 1 }), deps)).nights).toBe(1);
  });

  it('beyond the provider horizon or without airport: only daily costs', async () => {
    const far = await estimateTrip('GE', 'GYD', input({ startDate: addDays(TODAY, 366) }), deps);
    expect(far.missing).toEqual(['flight', 'hotel']);
    expect(far.failed).toEqual([]);
    expect(far.totalCents).toBe(far.dailyCents);
    const none = await estimateTrip('XX', 'GYD', input(), deps);
    expect(none.airport).toBeNull();
    expect(none.missing).toEqual(['flight', 'hotel']);
  });

  it('provider failures degrade lines independently', async () => {
    const broken: FlightProvider = {
      name: 'broken',
      cheapestByDay: async () => [],
      cheapestRoundTrip: () => Promise.reject(new Error('down')),
    };
    const errors: string[] = [];
    const r = await estimateTrip('GE', 'GYD', input(), {
      ...deps,
      flights: broken,
      onError: (line) => errors.push(line),
    });
    expect(r.flight).toBeNull();
    expect(r.hotel).not.toBeNull();
    expect(r.missing).toEqual(['flight']);
    expect(r.failed).toEqual(['flight']);
    expect(errors).toEqual(['flight']);

    const noHotels: HotelProvider = {
      name: 'broken',
      cheapestStay: () => Promise.reject(new Error('down')),
      stays: () => Promise.reject(new Error('down')),
    };
    const both = await estimateTrip('GE', 'GYD', input(), {
      ...deps,
      flights: broken,
      hotels: noHotels,
    });
    expect(both.failed).toEqual(['flight', 'hotel']);
    expect(both.totalCents).toBe(both.dailyCents);
  });

  it('caches provider calls', async () => {
    let calls = 0;
    const counting: HotelProvider = {
      name: 'counting',
      cheapestStay: () => Promise.resolve(null),
      stays: (q) => {
        calls++;
        return new MockHotelProvider().stays(q);
      },
    };
    const cache = new MemoryCache();
    const d = { ...deps, hotels: counting, cache };
    await estimateTrip('GE', 'GYD', input(), d);
    await estimateTrip('GE', 'GYD', input({ style: 'comfort' }), d);
    expect(calls).toBe(1);
  });
});

describe('hotel providers: stays', () => {
  it('mock returns 4 rated hotels cheapest first; cheapestStay is the first', async () => {
    const h = new MockHotelProvider();
    const list = await h.stays(hotelQuery);
    expect(list).toHaveLength(4);
    expect(list.map((q) => q.totalCents)).toEqual(
      [...list.map((q) => q.totalCents)].sort((a, b) => a - b),
    );
    expect(await h.cheapestStay(hotelQuery)).toEqual(list[0]);
    expect(await h.stays(hotelQuery)).toEqual(list);
    expect(await h.stays({ ...hotelQuery, countryCode: 'ZZ' })).toEqual([]);
  });
  it('Travelpayouts hotel stub is not implemented', async () => {
    await expect(new TravelpayoutsHotelProvider('tok').stays(hotelQuery)).rejects.toThrow(
      ProviderNotImplementedError,
    );
  });
});

describe('estimate without a country guide', () => {
  const deps = { flights: new MockFlightProvider(), hotels: new MockHotelProvider(), today: TODAY };
  it('prices flight and hotel but leaves daily costs out', async () => {
    const r = await estimateTrip(
      'GE',
      'GYD',
      { days: 5, travelers: 1, style: 'comfort', startDate: '2027-03-01', avgDailyUsd: null },
      deps,
    );
    expect(r.dailyCents).toBeNull();
    expect(r.missing).toEqual(['daily']);
    expect(r.totalCents).toBe((r.flight?.totalCents ?? 0) + (r.hotel?.totalCents ?? 0));
  });
  it('accepts an optional positive daily cost', () => {
    const schema = estimateSchema(TODAY);
    expect(schema.parse({ startDate: TODAY, dailyCustom: '35' }).dailyCustom).toBe(35);
    expect(schema.parse({ startDate: TODAY }).dailyCustom).toBeUndefined();
    const bad = schema.safeParse({ startDate: TODAY, dailyCustom: '-5' });
    expect(bad.success ? null : bad.error.issues[0]?.message).toBe('daily_invalid');
  });
});
