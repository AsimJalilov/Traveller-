import { describe, expect, it, vi } from 'vitest';
import {
  MemoryCache,
  MockFlightProvider,
  parseFareCalendarQuery,
  type FareCalendarQuery,
  type FlightProvider,
} from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('./redis', () => ({ getSearchCache: () => undefined }));
vi.mock('./search', () => ({
  getLimiter: () => undefined,
  providersInfo: () => ({ flights: new MockFlightProvider(), isMock: true }),
  todayUtc: () => '2026-12-25',
}));
vi.mock('@/lib/currency', () => ({
  userMoney: async (preferred: string | null) => ({
    currency: preferred ?? 'AZN',
    converts: () => true,
    show: (c: number) => Math.round(c * 1.7),
  }),
}));

const { getFareCalendar, rawFareCalendarQuery } = await import('./fare-calendar');

const today = '2026-12-25';
const query = (nights = '7'): FareCalendarQuery => {
  const r = parseFareCalendarQuery({ destination: 'TBS', month: '2027-01', nights }, today);
  if (!r.ok) throw new Error(r.code);
  return r.query;
};

function counting(fail = false) {
  const mock = new MockFlightProvider();
  const nights: number[] = [];
  const flights: FlightProvider = {
    name: 'counting',
    cheapestRoundTrip: (q) => mock.cheapestRoundTrip(q),
    async cheapestByDay(q) {
      nights.push(q.nights);
      if (fail) throw new Error('down');
      return mock.cheapestByDay(q);
    },
  };
  return { flights, nights };
}

const user = { homeAirport: 'GYD', currency: 'AZN' };

describe('getFareCalendar', () => {
  it('prices in the user currency, provider USD kept for the alert form', async () => {
    const { flights } = counting();
    const data = await getFareCalendar(user, query(), { flights, isMock: true, today });
    expect(data?.currency).toBe('AZN');
    const usd = await new MockFlightProvider().cheapestByDay({
      origin: 'GYD',
      destination: 'TBS',
      month: '2027-01',
      nights: 7,
      currency: 'USD',
    });
    const first = usd[0];
    if (!first || !data) throw new Error('no data');
    const cell = data.calendar.weeks.flat().find((c) => c.date === first.date);
    expect(cell?.fare?.pricePerPersonCents).toBe(
      Math.round((first.pricePerPersonCents * 1.7) / 100) * 100,
    );
    expect(data.providerCents[first.date]).toBe(first.pricePerPersonCents);
    // Late December opens January, so the range reaches December 2027 (the "Ən ucuz vaxt" window).
    expect(data.months).toEqual({ first: '2026-12', last: '2027-12' });
  });

  it('a second load within the TTL makes no provider call; other nights reload', async () => {
    const { flights, nights } = counting();
    const cache = new MemoryCache();
    const deps = { flights, isMock: true, cache, today };
    await getFareCalendar(user, query(), deps);
    await getFareCalendar({ ...user, currency: 'USD' }, query(), deps);
    expect(nights).toEqual([7]);
    await getFareCalendar(user, query('3'), deps);
    expect(nights).toEqual([7, 3]);
  });

  it('provider failure returns null', async () => {
    const { flights } = counting(true);
    expect(await getFareCalendar(user, query(), { flights, isMock: false, today })).toBeNull();
  });
});

describe('rawFareCalendarQuery', () => {
  it('falls back to the home airport', () => {
    const sp = new URLSearchParams('to=TBS&nights=5');
    expect(rawFareCalendarQuery((k) => sp.get(k), { homeAirport: 'NAJ' })).toEqual({
      origin: 'NAJ',
      destination: 'TBS',
      month: null,
      nights: '5',
    });
  });
});
