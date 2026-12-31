import { describe, expect, it, vi } from 'vitest';
import { MockFlightProvider, MockHotelProvider, type VisaType } from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) =>
      new Response(JSON.stringify(body), { status: init?.status ?? 200 }),
  },
}));
vi.mock('@/lib/api', () => ({
  apiThrottle: async () => null,
  apiOptionalUser: async () => null,
  passportOf: () => 'AZ',
  apiLocale: () => 'az',
  apiError: (code: string, status: number) =>
    new Response(JSON.stringify({ error: code }), { status }),
  apiJson: (data: unknown) => new Response(JSON.stringify(data), { status: 200 }),
}));
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({
    currency: 'AZN',
    converts: () => true,
    show: (c: number) => Math.round(c * 1.7),
  }),
}));
vi.mock('@/lib/search/search', async () => {
  const actual = await vi.importActual<typeof import('@/lib/search/search')>('@/lib/search/search');
  return {
    ...actual,
    providersInfo: () => ({
      flights: new MockFlightProvider(),
      hotels: new MockHotelProvider(),
      isMock: true,
    }),
  };
});
const COUNTRIES: Record<string, { code: string; guide: boolean; visa: VisaType }> = {
  georgia: { code: 'GE', guide: true, visa: 'visa_free' },
  india: { code: 'IN', guide: false, visa: 'evisa' },
  'united-kingdom': { code: 'GB', guide: false, visa: 'visa_required' },
};
vi.mock('@/lib/country', () => ({
  getCountryBySlug: async (slug: string) => {
    const c = COUNTRIES[slug];
    return c ? { code: c.code, slug, flag: '', region: 'x' } : null;
  },
  getGuide: async (code: string) =>
    Object.values(COUNTRIES).find((c) => c.code === code && c.guide)
      ? { avgDailyBudget: 35 }
      : null,
}));
vi.mock('@/lib/visa', () => ({
  getVisaRule: async (_p: string, code: string) => {
    const c = Object.values(COUNTRIES).find((x) => x.code === code);
    return c ? { type: c.visa } : null;
  },
}));

const { GET } = await import('./route');

const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
async function call(slug: string, query = '') {
  const res = await GET(
    new Request(`https://site.test/api/v1/countries/${slug}/estimate?startDate=${future}${query}`),
    { params: Promise.resolve({ slug }) } as never,
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('GET /api/v1/countries/[slug]/estimate', () => {
  it('visa-free country with a guide: daily line included', async () => {
    const { status, body } = await call('georgia');
    expect(status).toBe(200);
    expect(body.dailyCents).toBeGreaterThan(0);
    expect(body.visa).toEqual({ type: 'visa_free', visaFree: true, feeIncluded: false });
  });

  it.each([
    ['india', 'evisa'],
    ['united-kingdom', 'visa_required'],
  ])('%s without a guide: 200, visa field, no daily line', async (slug, type) => {
    const { status, body } = await call(slug);
    expect(status).toBe(200);
    expect(body.visa).toEqual({ type, visaFree: false, feeIncluded: false });
    expect(body.dailyCents).toBeNull();
    expect(body.dailySource).toBeNull();
    expect(body.missing).toContain('daily');
    expect((body.display as { daily: unknown; totalLabel: string }).daily).toBeNull();
  });

  it('a typed daily cost is used (with the style factor) when there is no guide', async () => {
    const { body } = await call('india', '&dailyCustom=20&style=standard&days=3&travelers=2');
    expect(body.dailyCents).toBe(20 * 100 * 2 * 3 * 2);
    expect(body.dailySource).toBe('custom');
    expect(body.missing).not.toContain('daily');
  });

  it('unknown country 404, invalid daily cost 400', async () => {
    expect((await call('atlantis')).status).toBe(404);
    const bad = await call('india', '&dailyCustom=-3');
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ field: 'dailyCustom', code: 'daily_invalid' });
  });
});
