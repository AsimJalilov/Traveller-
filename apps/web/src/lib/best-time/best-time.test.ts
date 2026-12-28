import { describe, expect, it, vi } from 'vitest';
import {
  MemoryCache,
  MockFlightProvider,
  MockHotelProvider,
  ProviderNotImplementedError,
  buildOutlook,
  parseBestTimeQuery,
  type BestTimeQuery,
  type FlightProvider,
  type HotelProvider,
} from '@travelapp/core';
import { getMessages } from '@travelapp/i18n';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({
    currency: 'AZN',
    converts: () => true,
    show: (c: number) => Math.round(c * 1.7),
    toStored: (c: number) => c / 1.7,
  }),
}));
vi.mock('@/lib/country', () => ({ getGuide: async () => ({ avgDailyBudget: 40 }) }));
vi.mock('@/lib/holidays', () => ({ publishedHolidays: async () => [], visaLeadDays: () => 60 }));
vi.mock('@/lib/visa', () => ({
  getVisaRule: async () => ({ type: 'visa_free', typicalProcessingDays: null }),
}));
vi.mock('@/lib/search/redis', () => ({ getRedis: () => null, getSearchCache: () => undefined }));
vi.mock('@travelapp/db', () => ({ advisorRepo: {}, alertRepo: {}, getPrisma: () => ({}) }));

const { getBestTimeInput } = await import('./loader');
const { getFareCalendar } = await import('@/lib/search/fare-calendar');
const { outlookView, advisorTemplate, advisorContext, monthName, seasonMonthsText } =
  await import('./view');

const TODAY = '2026-12-28';
const parsed = parseBestTimeQuery({
  to: 'TBS',
  from: 'GYD',
  nights: '7',
  travellers: '2',
  style: 'budget',
});
if (!parsed.ok) throw new Error('query');
const Q: BestTimeQuery = parsed.query;
const USER = { homeAirport: 'GYD', currency: 'AZN', passport: 'AZ' };

function counting(base: FlightProvider = new MockFlightProvider()) {
  const calls: string[] = [];
  const flights: FlightProvider = {
    name: 'mock',
    cheapestRoundTrip: (q) => base.cheapestRoundTrip(q),
    cheapestByDay: (q) => {
      calls.push(q.month);
      return base.cheapestByDay(q);
    },
  };
  return { flights, calls };
}

describe('getBestTimeInput', () => {
  it('loads 12 months once and serves the second request from cache', async () => {
    const { flights, calls } = counting();
    const cache = new MemoryCache();
    const deps = { flights, hotels: new MockHotelProvider(), isMock: true, cache, today: TODAY };
    const a = await getBestTimeInput(USER, Q, 'az', deps);
    expect(a.months).toHaveLength(12);
    expect(calls).toHaveLength(12);
    const b = await getBestTimeInput(USER, Q, 'az', deps);
    expect(calls).toHaveLength(12);
    expect(b.months).toEqual(a.months);
    expect(a.currency).toBe('AZN');
    expect(a.hotelsIncluded).toBe(true);
    expect(a.dailyCents).not.toBeNull();
  });

  it('reuses the fare calendar month already in the cache (AC8)', async () => {
    const { flights, calls } = counting();
    const cache = new MemoryCache();
    await getFareCalendar(
      { homeAirport: 'GYD', currency: 'AZN' },
      { origin: 'GYD', destination: 'TBS', countryCode: 'GE', month: '2027-03', nights: 7 },
      { flights, cache, today: TODAY, isMock: true },
    );
    expect(calls).toEqual(['2027-03']);
    await getBestTimeInput(USER, Q, 'az', {
      flights,
      hotels: new MockHotelProvider(),
      isMock: true,
      cache,
      today: TODAY,
    });
    expect(calls).toHaveLength(12);
    expect(calls.filter((m) => m === '2027-03')).toHaveLength(1);
  });

  it('marks a failed month without failing the outlook', async () => {
    const base = new MockFlightProvider();
    const flights: FlightProvider = {
      name: 'mock',
      cheapestRoundTrip: (q) => base.cheapestRoundTrip(q),
      cheapestByDay: async (q) => {
        if (q.month === '2027-05') throw new Error('boom');
        return base.cheapestByDay(q);
      },
    };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const input = await getBestTimeInput(USER, Q, 'az', {
      flights,
      hotels: new MockHotelProvider(),
      isMock: true,
      today: TODAY,
    });
    err.mockRestore();
    expect(input.months.find((m) => m.month === '2027-05')?.failed).toBe(true);
    const o = buildOutlook(input, TODAY);
    expect(o.allFailed).toBe(false);
    expect(o.months.find((m) => m.month === '2027-05')?.rank).toBeNull();
  });

  it('treats a hotel stub as "hotel not included", not as a failure', async () => {
    const hotels: HotelProvider = {
      name: 'travelpayouts',
      cheapestStay: async () => {
        throw new ProviderNotImplementedError('hotels', 'stays');
      },
      stays: async () => {
        throw new ProviderNotImplementedError('hotels', 'stays');
      },
    };
    const input = await getBestTimeInput(USER, Q, 'az', {
      flights: new MockFlightProvider(),
      hotels,
      isMock: false,
      today: TODAY,
    });
    expect(input.hotelsIncluded).toBe(false);
    expect(input.months.every((m) => m.hotel === null)).toBe(true);
  });
});

describe('outlook view', () => {
  async function view(locale: 'az' | 'en' | 'ru' | 'tr' = 'az') {
    const input = await getBestTimeInput(USER, Q, locale, {
      flights: new MockFlightProvider(),
      hotels: new MockHotelProvider(),
      isMock: true,
      today: TODAY,
    });
    const o = buildOutlook(input, TODAY);
    const t = getMessages(locale);
    const v = outlookView(o, {
      locale,
      t,
      destinationName: 'Gürcüstan',
      today: TODAY,
      toProviderUnits: (c) => Math.ceil(c / 170),
    });
    return { o, v, t };
  }

  it('formats every month with a label, a11y text and actions', async () => {
    const { v, o } = await view();
    expect(v.months).toHaveLength(12);
    expect(v.months[0]?.label).toBe('Yanvar 2027');
    for (const m of v.months) {
      expect(m.a11y).toContain(m.label);
      if (m.perPersonCents !== null) {
        expect(m.actions?.calendarHref).toContain(`month=${m.month}`);
        expect(m.actions?.alertHref).toContain('departTo=');
        expect(m.actions?.tripHref).toContain('/az/trips/new?');
        expect(m.barPercent).toBeGreaterThan(0);
        expect(m.barPercent).toBeLessThanOrEqual(100);
      }
    }
    expect(v.headline.kind).toBe(
      o.reason === 'ok' ? 'ok' : o.reason === 'thin_data' ? 'thin' : 'none',
    );
    expect(v.seasons.map((s) => s.season)).toEqual(['winter', 'spring', 'summer', 'autumn']);
  });

  it('uses the Azerbaijani ablative by the currency word ("…-dan")', async () => {
    const { v } = await view();
    const from = v.months.find((m) => m.fromText)?.fromText ?? '';
    expect(from).toMatch(/₼-dan$/);
    expect(v.headline.kind === 'ok' && v.headline.small).toMatch(/₼-dan$/);
  });

  it('builds a template from the outlook only (no invented numbers)', async () => {
    const { o, v, t } = await view('en');
    const ctx = advisorContext(o, v, 'en', t);
    const tpl = advisorTemplate(o, v, 'en', t);
    expect(tpl.suggestions.map((s) => s.id)).toEqual(['why', 'holiday', 'season']);
    expect(ctx.template.explain).toBe(tpl.explain);
    expect(ctx.facts).toContain('2027-01');
    expect(tpl.explain.length).toBeGreaterThan(20);
  });

  it('names months and seasons in each locale', () => {
    expect(monthName('ru', '2027-03')).toBe('Март 2027');
    expect(monthName('en', '2027-03')).toBe('March 2027');
    expect(seasonMonthsText('az', ['2027-01', '2027-02', '2027-12'])).toBe(
      'Yanvar, fevral, dekabr 2027',
    );
  });
});

describe('month names', () => {
  it('capitalises Azerbaijani and Turkish "i" as "İ"', async () => {
    const { monthName: name } = await import('./view');
    expect(name('az', '2027-06')).toBe('İyun 2027');
    expect(name('tr', '2027-04')).toBe('Nisan 2027');
    expect(name('az', '2027-07')).toBe('İyul 2027');
  });
});
