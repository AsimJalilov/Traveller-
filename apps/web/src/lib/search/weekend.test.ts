import { describe, expect, it, vi } from 'vitest';
import {
  MemoryCache,
  MockHotelProvider,
  MockVisaDataProvider,
  type FlightProvider,
  type VisaRuleRecord,
} from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/visa', () => ({ getVisaProvider: () => ({}) }));
vi.mock('./redis', () => ({ getSearchCache: () => undefined }));
const RATE: Record<string, number> = { AZN: 1.7, EUR: 0.9, USD: 1 };
vi.mock('@/lib/currency', () => ({
  userMoney: async (preferred: string | null) => {
    const currency = preferred ?? 'AZN';
    return {
      currency,
      converts: () => true,
      show: (c: number) => Math.round(c * (RATE[currency] ?? 1)),
    };
  },
}));

const { getWeekendTrips, loadWeekendSection, weekendSearchHref } = await import('./weekend');

const rule = (destinationCode: string, type: VisaRuleRecord['type']): VisaRuleRecord => ({
  passportCountryCode: 'AZ',
  destinationCode,
  type,
  maxStayDays: 90,
  notes: null,
  evisaUrl: null,
  altEntry: null,
  sourceUrl: 'https://example.com',
  lastVerifiedAt: new Date('2026-12-01'),
  verifiedBy: 'test',
});

const visa = new MockVisaDataProvider([
  rule('GE', 'visa_free'),
  rule('TR', 'visa_free'),
  rule('MV', 'visa_on_arrival'),
]);

function countingFlights(fail = false) {
  let calls = 0;
  const flights: FlightProvider = {
    name: 'counting',
    cheapestByDay: async () => [],
    async cheapestRoundTrip(q) {
      calls++;
      if (fail) throw new Error('down');
      return {
        provider: 'counting',
        origin: q.origin,
        destination: q.destination,
        departDate: q.departDate,
        returnDate: q.returnDate,
        pricePerPersonCents: 10_000,
        currency: q.currency,
        airline: null,
        transfers: 0,
        bookingUrl: 'https://example.com/f',
      };
    },
  };
  return { flights, calls: () => calls };
}

const user = { homeAirport: null, currency: 'AZN', passports: [{ countryCode: 'AZ' }] };

describe('weekend trips (web)', () => {
  it('makes no provider calls for guests', async () => {
    const c = countingFlights();
    const deps = vi.fn(() => ({
      visa,
      flights: c.flights,
      hotels: new MockHotelProvider(),
      isMock: true,
      today: '2026-12-25',
    }));
    expect(await loadWeekendSection(null, deps)).toEqual({ kind: 'guest' });
    expect(deps).not.toHaveBeenCalled();
    expect(c.calls()).toBe(0);
  });

  it('loads 4 weekends from GYD in AZN and serves a second load from the cache', async () => {
    const c = countingFlights();
    const deps = {
      visa,
      flights: c.flights,
      hotels: new MockHotelProvider(),
      isMock: true,
      cache: new MemoryCache(),
      today: '2026-12-25',
    };
    const a = await getWeekendTrips(user, deps);
    expect(a?.origin).toBe('GYD');
    expect(a?.currency).toBe('AZN');
    expect(a?.isMock).toBe(true);
    expect(a?.weekends.map((w) => w.departDate)).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-15',
      '2027-01-22',
    ]);
    expect(a?.weekends[0]?.options.map((o) => o.destinationCode).sort()).toEqual(['GE', 'TR']);
    const n = c.calls();
    expect(n).toBe(8); // 2 visa-free destinations × 4 weekends
    const b = await getWeekendTrips(user, deps);
    expect(c.calls()).toBe(n);
    expect(b).toEqual(JSON.parse(JSON.stringify(a)));
  });

  it('uses the home airport and the profile currency', async () => {
    const c = countingFlights();
    const r = await getWeekendTrips(
      { ...user, homeAirport: 'IST', currency: 'EUR' },
      {
        visa,
        flights: c.flights,
        hotels: new MockHotelProvider(),
        isMock: false,
        today: '2026-12-25',
      },
    );
    expect(r?.origin).toBe('IST');
    expect(r?.currency).toBe('EUR');
    // IST itself is the origin, so Türkiye is skipped.
    expect(r?.weekends[0]?.options.map((o) => o.destinationCode)).toEqual(['GE']);
  });

  it('returns an error when every provider call fails', async () => {
    const c = countingFlights(true);
    const deps = () => ({
      visa,
      flights: c.flights,
      hotels: new MockHotelProvider(),
      isMock: true,
      today: '2026-12-25',
    });
    expect(await loadWeekendSection(user, deps)).toEqual({ kind: 'error' });
  });

  it('links "See more" to the prefilled search', () => {
    expect(
      weekendSearchHref('az', 'GYD', { departDate: '2027-01-01', returnDate: '2027-01-03' }),
    ).toBe('/az/search?origin=GYD&departDate=2027-01-01&returnDate=2027-01-03&flexDays=0');
  });
});
