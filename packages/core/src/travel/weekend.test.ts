import { describe, expect, it, vi } from 'vitest';
import { MemoryCache } from '../cache/cache';
import { MockVisaDataProvider, type VisaRuleRecord } from '../providers/visa-data';
import { matchesVisaFilter, VISA_TYPES } from '../visa/types';
import { searchBudgetTrips } from './budget-search';
import { nightsBetween } from './money';
import { MockFlightProvider, MockHotelProvider, type FlightProvider } from './providers';
import { nextWeekends, searchWeekendTrips, weekendTripsFailed } from './weekend';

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
  rule('RS', 'visa_free', 2), // 3 stay days exceed the 2-day stay
  rule('UZ', 'visa_free', 90),
  rule('MV', 'visa_on_arrival', 30),
  rule('AE', 'evisa', 30),
  rule('GB', 'eta', 180),
  rule('DE', 'visa_required', null),
  {
    ...rule('MX', 'visa_required', null),
    altEntry: { visas: ['US'], maxStayDays: 180, conditions: {} },
  },
]);

const airports = {
  GE: 'TBS',
  TR: 'IST',
  RS: 'BEG',
  UZ: 'TAS',
  MV: 'MLE',
  AE: 'DXB',
  GB: 'LHR',
  DE: 'BER',
  MX: 'MEX',
};

const counting = (prices: Record<string, number | null>, fail = false) => {
  const calls: string[] = [];
  const flights: FlightProvider = {
    name: 'fixed',
    cheapestByDay: async () => [],
    async cheapestRoundTrip(q) {
      calls.push(`${q.destination}:${q.departDate}`);
      if (fail) throw new Error('down');
      const p = prices[q.destination];
      if (p === undefined || p === null) return null;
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
  };
  return { flights, calls };
};

const hotels = new MockHotelProvider();

describe('nextWeekends', () => {
  it('starts on the first Friday strictly after today', () => {
    expect(nextWeekends('2026-12-25', 4)).toEqual([
      { departDate: '2027-01-01', returnDate: '2027-01-03' },
      { departDate: '2027-01-08', returnDate: '2027-01-10' },
      { departDate: '2027-01-15', returnDate: '2027-01-17' },
      { departDate: '2027-01-22', returnDate: '2027-01-24' },
    ]);
    expect(nextWeekends('2026-12-24', 1)).toEqual([
      { departDate: '2026-12-25', returnDate: '2026-12-27' },
    ]);
    expect(nextWeekends('2026-12-26')[0]?.departDate).toBe('2027-01-01');
    expect(nextWeekends('2026-12-25')).toHaveLength(4);
  });
});

describe('visa_free_strict filter', () => {
  it('keeps only visa_free', () => {
    expect(VISA_TYPES.filter((t) => matchesVisaFilter(t, 'visa_free_strict'))).toEqual([
      'visa_free',
    ]);
  });
});

describe('searchBudgetTrips without a budget', () => {
  it('treats every option as within budget', async () => {
    const { flights } = counting({ TBS: 50_000_00 });
    const r = await searchBudgetTrips(
      'AZ',
      {
        origin: 'GYD',
        departDate: '2027-01-01',
        returnDate: '2027-01-03',
        flexDays: 0,
        budget: null,
        travelers: 1,
        visaFilter: 'visa_free_strict',
      },
      { visa, flights, hotels, airports },
    );
    expect(r.budgetCents).toBeNull();
    expect(r.options[0]?.withinBudget).toBe(true);
  });
});

describe('searchWeekendTrips', () => {
  const prices = {
    TBS: 10_000,
    IST: 15_000,
    BEG: 1_000,
    TAS: 20_000,
    MLE: 500,
    DXB: 500,
    LHR: 500,
    BER: 500,
    MEX: 500,
  };

  it('returns 4 weekends of up to 3 visa-free trips, total ascending', async () => {
    const { flights } = counting(prices);
    const r = await searchWeekendTrips(
      'AZ',
      { origin: 'GYD', today: '2026-12-25' },
      { visa, flights, hotels, airports },
    );
    expect(r.origin).toBe('GYD');
    expect(r.weekends.map((w) => w.departDate)).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-15',
      '2027-01-22',
    ]);
    for (const w of r.weekends) {
      expect(w.options.length).toBeLessThanOrEqual(3);
      expect(w.options.every((o) => o.visa.type === 'visa_free')).toBe(true);
      // Visa on arrival, e-visa, ETA, visa required and third-country entry never appear.
      for (const code of ['MV', 'AE', 'GB', 'DE', 'MX', 'RS'])
        expect(w.options.some((o) => o.destinationCode === code)).toBe(false);
      const totals = w.options.map((o) => o.totalCents);
      expect(totals).toEqual([...totals].sort((a, b) => a - b));
      for (const o of w.options) {
        expect(nightsBetween(o.departDate, o.returnDate)).toBe(2);
        expect(o.departDate).toBe(w.departDate);
      }
    }
    expect(r.weekends[0]?.options).toHaveLength(3);
    expect(weekendTripsFailed(r)).toBe(false);
  });

  it('drops options whose 3 stay days exceed maxStayDays', async () => {
    const { flights } = counting({ BEG: 100 });
    const r = await searchWeekendTrips(
      'AZ',
      { origin: 'GYD', today: '2026-12-25', count: 1 },
      { visa, flights, hotels, airports },
    );
    expect(r.weekends[0]?.options).toEqual([]);
  });

  it('only asks providers about visa-free destinations', async () => {
    const { flights, calls } = counting(prices);
    await searchWeekendTrips(
      'AZ',
      { origin: 'GYD', today: '2026-12-25', count: 1 },
      { visa, flights, hotels, airports },
    );
    expect(calls.map((c) => c.split(':')[0]).sort()).toEqual(['BEG', 'IST', 'TAS', 'TBS']);
  });

  it('reports failure when every provider call fails', async () => {
    const { flights } = counting(prices, true);
    const r = await searchWeekendTrips(
      'AZ',
      { origin: 'GYD', today: '2026-12-25' },
      { visa, flights, hotels, airports },
    );
    expect(r.weekends.every((w) => w.options.length === 0)).toBe(true);
    expect(weekendTripsFailed(r)).toBe(true);
  });

  it('serves a second load from the cache', async () => {
    const flights = new MockFlightProvider();
    const spy = vi.spyOn(flights, 'cheapestRoundTrip');
    const deps = { visa, flights, hotels, airports, cache: new MemoryCache() };
    const a = await searchWeekendTrips('AZ', { origin: 'GYD', today: '2026-12-25' }, deps);
    const n = spy.mock.calls.length;
    expect(n).toBeGreaterThan(0);
    const b = await searchWeekendTrips('AZ', { origin: 'GYD', today: '2026-12-25' }, deps);
    expect(spy.mock.calls.length).toBe(n);
    expect(b).toEqual(a);
  });
});
