import { describe, expect, it, vi } from 'vitest';
import { MockFlightProvider, MockHotelProvider, type FlightProvider } from '@travelapp/core';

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

const { getTripEstimate, parseEstimate, estimateSearchHref } = await import('./estimate');

const TODAY = '2026-12-25';
const deps = {
  flights: new MockFlightProvider(),
  hotels: new MockHotelProvider(),
  isMock: true,
  today: TODAY,
};
const params = {
  days: 5,
  travelers: 2,
  style: 'standard' as const,
  startDate: '2027-03-01',
};

describe('parseEstimate', () => {
  it('returns the first invalid field with its code', () => {
    expect(parseEstimate({ days: '31', startDate: TODAY }, TODAY)).toEqual({
      ok: false,
      field: 'days',
      code: 'days_invalid',
    });
    expect(parseEstimate({ startDate: '2026-12-24' }, TODAY)).toEqual({
      ok: false,
      field: 'startDate',
      code: 'date_in_past',
    });
    expect(parseEstimate({}, TODAY)).toMatchObject({ ok: false, field: 'startDate' });
  });
  it('fills defaults', () => {
    expect(parseEstimate({ startDate: TODAY }, TODAY)).toEqual({
      ok: true,
      params: { days: 5, travelers: 1, style: 'budget', startDate: TODAY },
    });
  });
});

describe('getTripEstimate', () => {
  it('converts every line to the user currency and sums the shown lines', async () => {
    const usd = await getTripEstimate(
      {
        countryCode: 'GE',
        avgDailyUsd: 40,
        params,
        user: { homeAirport: null, currency: 'USD' },
        locale: 'az',
      },
      deps,
    );
    const eur = await getTripEstimate(
      {
        countryCode: 'GE',
        avgDailyUsd: 40,
        params,
        user: { homeAirport: null, currency: 'EUR' },
        locale: 'az',
      },
      deps,
    );
    expect(usd?.currency).toBe('USD');
    expect(eur?.currency).toBe('EUR');
    expect(usd?.dailyCents).toBe(80_000);
    expect(eur?.dailyCents).toBe(72_000);
    expect(eur?.totalCents).toBe(
      (eur?.flight?.totalCents ?? 0) + (eur?.hotel?.totalCents ?? 0) + (eur?.dailyCents ?? 0),
    );
    expect(eur?.hotel).toMatchObject({ stars: 3, tier: 'stars' });
    expect(eur?.flight?.href).toMatch(/^\/go\?/);
    expect(eur?.hotel?.href).toMatch(/^\/go\?.*k=hotel/);
    expect(eur?.origin).toBe('GYD');
  });

  it('guests get AZN; provider failure keeps daily costs', async () => {
    const broken: FlightProvider = {
      name: 'broken',
      cheapestByDay: async () => [],
      cheapestRoundTrip: () => Promise.reject(new Error('down')),
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await getTripEstimate(
      { countryCode: 'GE', avgDailyUsd: 40, params, user: null, locale: 'en' },
      { ...deps, flights: broken },
    );
    spy.mockRestore();
    expect(r?.currency).toBe('AZN');
    expect(r?.flight).toBeNull();
    expect(r?.missing).toEqual(['flight']);
    expect(r?.dailyCents).toBe(136_000);
    expect(r?.searchHref).toBe(
      '/en/search?origin=GYD&departDate=2027-03-01&returnDate=2027-03-05&flexDays=0&travelers=2',
    );
  });
});

describe('estimateSearchHref', () => {
  it('a 1-day trip searches one night', () => {
    expect(
      estimateSearchHref('az', {
        origin: 'GYD',
        startDate: '2027-03-01',
        endDate: '2027-03-01',
        nights: 1,
        travelers: 1,
      }),
    ).toContain('returnDate=2027-03-02');
  });
});
