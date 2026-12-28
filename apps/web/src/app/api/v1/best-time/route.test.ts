import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockFlightProvider, MockHotelProvider } from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => {
  class NextResponse extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new NextResponse(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  }
  return { NextResponse };
});
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '10.0.0.9' }),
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
const flightCalls = { n: 0 };
vi.mock('@/lib/search/search', async () => {
  const actual = await vi.importActual<typeof import('@/lib/search/search')>('@/lib/search/search');
  const mock = new MockFlightProvider();
  return {
    ...actual,
    getLimiter: () => undefined,
    todayUtc: () => '2026-12-28',
    providersInfo: () => ({
      flights: {
        name: 'mock',
        cheapestRoundTrip: mock.cheapestRoundTrip.bind(mock),
        cheapestByDay: (q: Parameters<MockFlightProvider['cheapestByDay']>[0]) => {
          flightCalls.n++;
          return mock.cheapestByDay(q);
        },
      },
      hotels: new MockHotelProvider(),
      isMock: true,
    }),
  };
});
const logged: { kind: string; outcome: string }[] = [];
vi.mock('@travelapp/db', () => ({
  getPrisma: () => ({}),
  alertRepo: { routeSnapshots: async () => [] },
  billingRepo: { entitlements: async () => ({ premium: false, advisorPerDay: 5 }) },
  advisorRepo: {
    upsertFareMonthSample: async () => {},
    logUsage: async (_db: unknown, row: { kind: string; outcome: string }) => {
      logged.push(row);
    },
    questionUsage: async () => ({
      count: logged.filter((r) => r.kind === 'question' && r.outcome !== 'failed').length,
      resetAt: null,
    }),
  },
}));

vi.stubEnv('RATE_LIMITS', 'off');
vi.stubEnv('ADVISOR_PROVIDER', 'mock');

const { GET } = await import('./route');
const { GET: EXPLAIN } = await import('./explain/route');
const { POST: ASK } = await import('./ask/route');
const { getMessages } = await import('@travelapp/i18n');

const auth = { authorization: 'Bearer ok' };
const url = (path = '', q = 'to=TBS&nights=7&travellers=1&style=budget') =>
  `https://site.test/api/v1/best-time${path}?${q}`;

beforeEach(() => {
  logged.length = 0;
  vi.stubEnv('BEST_TIME_ENABLED', '');
});

describe('GET /api/v1/best-time', () => {
  it('needs sign-in (401) and makes no provider call', async () => {
    const before = flightCalls.n;
    const r = await GET(new Request(url()));
    expect(r.status).toBe(401);
    expect(flightCalls.n).toBe(before);
  });

  it('is 404 when switched off', async () => {
    vi.stubEnv('BEST_TIME_ENABLED', 'false');
    expect((await GET(new Request(url(), { headers: auth }))).status).toBe(404);
    expect(
      (await ASK(new Request(url('/ask'), { method: 'POST', headers: auth, body: '{}' }))).status,
    ).toBe(404);
  });

  it('rejects a bad query (400 invalid_query)', async () => {
    const r = await GET(new Request(url('', 'to=XX1&nights=7'), { headers: auth }));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: 'invalid_query', field: 'to' });
    const same = await GET(new Request(url('', 'to=GYD&from=GYD'), { headers: auth }));
    expect(same.status).toBe(400);
  });

  it('returns 12 formatted months, seasons and the question allowance', async () => {
    const r = await GET(new Request(url(), { headers: auth }));
    expect(r.status).toBe(200);
    const b = (await r.json()) as {
      months: { month: string; view: { label: string } }[];
      view: { seasons: unknown[]; headline: { kind: string } };
      isMock: boolean;
      advisor: { left: number; limit: number };
      query: { from: string };
    };
    expect(b.months).toHaveLength(12);
    expect(b.months[0]?.view.label).toBe('Yanvar 2027');
    expect(b.view.seasons).toHaveLength(4);
    expect(b.isMock).toBe(true);
    expect(b.query.from).toBe('GYD');
    expect(b.advisor).toMatchObject({ left: 5, limit: 5 });
  });
});

describe('explain + ask', () => {
  it('explains for free (no usage row with the mock model)', async () => {
    const r = await EXPLAIN(new Request(url('/explain'), { headers: auth }));
    expect(r.status).toBe(200);
    const b = (await r.json()) as { text: string; provider: string };
    expect(b.text.length).toBeGreaterThan(10);
    expect(b.provider).toBe('mock');
    expect(logged.filter((x) => x.kind === 'question')).toHaveLength(0);
  });

  it('answers a suggested question, counts it and stops at the free limit', async () => {
    const t = getMessages('az');
    const body = (question: string) =>
      JSON.stringify({ to: 'TBS', nights: 7, travellers: 1, style: 'budget', question });
    const first = await ASK(
      new Request(url('/ask'), {
        method: 'POST',
        headers: auth,
        body: body(t.advisor.suggest.season),
      }),
    );
    expect(first.status).toBe(200);
    const a = (await first.json()) as { status: string; remaining: number };
    expect(a.status).toBe('answered');
    expect(a.remaining).toBe(4);
    for (let i = 0; i < 4; i++)
      await ASK(
        new Request(url('/ask'), { method: 'POST', headers: auth, body: body('Neçə gecə olsun?') }),
      );
    const over = await ASK(
      new Request(url('/ask'), { method: 'POST', headers: auth, body: body('Bir sual daha?') }),
    );
    expect(over.status).toBe(429);
    expect(await over.json()).toMatchObject({ error: 'limit', limit: 5 });
  });

  it('rejects too short questions without counting them', async () => {
    const r = await ASK(
      new Request(url('/ask'), {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({ to: 'TBS', question: 'a' }),
      }),
    );
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: 'too_short' });
    expect(logged).toHaveLength(0);
  });
});
