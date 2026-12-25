import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockFlightProvider, fareCalendarDefaultMonth, type FlightProvider } from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => {
  class NextResponse extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new NextResponse(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  }
  return { NextResponse };
});
const ip = { value: '10.0.0.1' };
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': ip.value }),
}));
const USER = { id: 'u1', homeAirport: 'GYD', currency: 'AZN', locale: 'az', passports: [] };
vi.mock('@/lib/api', async () => {
  const { NextResponse } = await import('next/server');
  const apiError = (code: string, status: number) => NextResponse.json({ error: code }, { status });
  return {
    apiError,
    apiJson: (data: unknown) => NextResponse.json(data),
    apiLocale: () => 'az',
    apiUser: async (req: Request) =>
      req.headers.get('authorization') === 'Bearer ok' ? USER : apiError('unauthorized', 401),
  };
});
vi.mock('@/lib/search/redis', () => ({ getRedis: () => null, getSearchCache: () => undefined }));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({ currency: 'AZN', converts: () => true, show: (c: number) => c * 2 }),
}));
vi.mock('@/lib/visa', () => ({
  getDestinations: async () => [
    { code: 'GE', name: 'Gürcüstan', flag: '🇬🇪', slug: 'georgia', type: 'visa_free' },
  ],
}));
const calls = { n: 0 };
vi.mock('@/lib/search/search', async () => {
  const actual = await vi.importActual<typeof import('@/lib/search/search')>('@/lib/search/search');
  const mock = new MockFlightProvider();
  const flights: FlightProvider = {
    name: 'mock',
    cheapestRoundTrip: (q) => mock.cheapestRoundTrip(q),
    cheapestByDay: (q) => {
      calls.n++;
      return mock.cheapestByDay(q);
    },
  };
  return {
    ...actual,
    getLimiter: () => undefined,
    providersInfo: () => ({ flights, hotels: null, isMock: true }),
  };
});

vi.stubEnv('RATE_LIMITS', '');

const { GET } = await import('./route');

const month = fareCalendarDefaultMonth(new Date().toISOString().slice(0, 10));
const call = async (query: string, auth = true) => {
  const res = await GET(
    new Request(`https://site.test/api/v1/fare-calendar?${query}`, {
      headers: auth ? { authorization: 'Bearer ok' } : {},
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

beforeEach(() => {
  calls.n = 0;
  ip.value = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
});

describe('GET /api/v1/fare-calendar', () => {
  it('401 without a token, and no provider call', async () => {
    expect((await call('destination=TBS', false)).status).toBe(401);
    expect(calls.n).toBe(0);
  });

  it('returns the built calendar in the user currency with partner links', async () => {
    const { status, body } = await call('destination=GE&nights=3');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      origin: 'GYD',
      destination: 'TBS',
      countryCode: 'GE',
      countryName: 'Gürcüstan',
      visaFree: true,
      month,
      nights: 3,
      currency: 'AZN',
      isMock: true,
    });
    const weeks = body.weeks as { inMonth: boolean; fare: { flightUrl: string } | null }[][];
    for (const w of weeks) expect(w).toHaveLength(7);
    const fares = weeks.flat().flatMap((c) => (c.fare ? [c.fare] : []));
    for (const f of fares) expect(f.flightUrl).toMatch(/^https:\/\/site\.test\/go\?.*k=flight/);
    expect(calls.n).toBe(1);
  });

  it('400 for a bad query', async () => {
    const r = await call('destination=TBS&nights=4');
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ field: 'nights', code: 'nights_invalid' });
    expect((await call('destination=ZZZ')).body).toMatchObject({ code: 'destination_invalid' });
  });

  it('the 31st request within a minute is refused with 429', async () => {
    for (let i = 0; i < 30; i++) expect((await call('destination=TBS&nights=4')).status).toBe(400);
    const r = await call('destination=TBS');
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ error: 'rate_limited' });
  });
});
