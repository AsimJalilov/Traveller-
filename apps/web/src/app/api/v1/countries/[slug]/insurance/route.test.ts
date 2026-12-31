import { describe, expect, it, vi } from 'vitest';
import { filterInsurance, type VisaType } from '@travelapp/core';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: { status?: number }) =>
      new Response(JSON.stringify(body), { status: init?.status ?? 200 }),
  },
}));
let throttled = false;
vi.mock('@/lib/api', () => ({
  apiThrottle: async () =>
    throttled ? new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 }) : null,
  apiOptionalUser: async () => null,
  passportOf: () => 'AZ',
  apiLocale: () => 'az',
  apiError: (code: string, status: number) =>
    new Response(JSON.stringify({ error: code }), { status }),
  apiJson: (data: unknown) => new Response(JSON.stringify(data), { status: 200 }),
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({
    currency: 'AZN',
    converts: () => true,
    show: (c: number, from: string) => Math.round(c * (from === 'EUR' ? 2 : 1)),
  }),
}));
const COUNTRIES: Record<string, { code: string; visa: VisaType }> = {
  germany: { code: 'DE', visa: 'visa_required' },
  georgia: { code: 'GE', visa: 'visa_free' },
};
vi.mock('@/lib/country', () => ({
  getCountryBySlug: async (slug: string) => {
    const c = COUNTRIES[slug];
    return c ? { code: c.code, slug, flag: '', region: 'x' } : null;
  },
}));
vi.mock('@/lib/visa', () => ({
  getVisaProvider: () => null,
  getVisaRule: async (_p: string, code: string) => {
    const c = Object.values(COUNTRIES).find((x) => x.code === code);
    return c ? { type: c.visa } : null;
  },
}));
vi.mock('@travelapp/db', () => ({
  getPrisma: () => ({}),
  insuranceRepo: {
    publishedRequirement: async (_db: unknown, code: string) =>
      code === 'DE'
        ? {
            required: true,
            minMedicalCover: 30_000,
            coverCurrency: 'EUR',
            appliesTo: ['visa_required'],
            text: { az: 'Ən azı {amount}.' },
            sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
            verifiedBy: 'Admin',
          }
        : null,
  },
}));

const { GET } = await import('./route');
const { GET: TOURS } = await import('../tours/route');
const { getInsuranceComparison } = await import('@/lib/insurance');

async function call(slug: string, query = '') {
  const res = await GET(
    new Request(`https://site.test/api/v1/countries/${slug}/insurance?${query}`),
    { params: Promise.resolve({ slug }) } as never,
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

interface Row {
  id: string;
  market: string;
  schengenValid: boolean | null;
  href: string;
  display: { price: string };
}

describe('GET /api/v1/countries/[slug]/insurance', () => {
  it('signed out, Germany: requirement, mixed rows with formatted prices and /go links', async () => {
    const { status, body } = await call('germany');
    expect(status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.days).toBe(7);
    expect((body.requirement as { line: string }).line).toMatch(/^Ən azı 30.000.€/);
    const items = body.items as Row[];
    expect(new Set(items.map((r) => r.market))).toEqual(new Set(['local', 'international']));
    for (const r of items) {
      expect(r.href).toMatch(/^https:\/\/site\.test\/go\?.*k=insurance/);
      expect(r.display.price).toMatch(/₼/);
    }
    expect((body.display as { subtitle: string }).subtitle).toBe('7 günlük səfər üçün, 1 nəfər');
  });

  it('returns the same rows and order as the web list for the same filters (AC15)', async () => {
    const start = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 29 * 86_400_000).toISOString().slice(0, 10);
    const { body } = await call(
      'germany',
      `start=${start}&end=${end}&travelers=2&schengenOnly=1&minCover=30000&minCoverCurrency=EUR&sort=cover`,
    );
    const web = await getInsuranceComparison({
      countryCode: 'DE',
      startDate: start,
      endDate: end,
      travelers: 2,
      visaType: 'visa_required',
      preferredCurrency: null,
      locale: 'az',
    });
    const expected = filterInsurance(web.quotes, {
      schengenOnly: true,
      minCover: { amount: 30_000, currency: 'EUR' },
      sort: 'cover',
    }).map((q) => q.id);
    expect((body.items as Row[]).map((r) => r.id)).toEqual(expected);
    expect(expected.length).toBeGreaterThan(0);
    expect((body.items as Row[]).every((r) => r.schengenValid === true)).toBe(true);
    expect(body.total).toBe(web.quotes.length);
  });

  it('visa-free Georgia: offers, no requirement line (AC7)', async () => {
    const { body } = await call('georgia');
    expect((body.items as Row[]).length).toBeGreaterThan(0);
    expect(body.requirement).toBeNull();
  });

  it('400 on bad dates / travellers, 404 on unknown country, 429 when throttled', async () => {
    expect((await call('germany', 'start=2020-01-01')).status).toBe(400);
    expect((await call('germany', 'travelers=0')).body).toEqual({
      error: 'invalid',
      field: 'travelers',
    });
    expect((await call('atlantis')).status).toBe(404);
    throttled = true;
    expect((await call('germany')).status).toBe(429);
    throttled = false;
  });
});

describe('GET /api/v1/countries/[slug]/tours', () => {
  it('up to 3 tours with partner links and formatted texts', async () => {
    const res = await TOURS(new Request('https://site.test/api/v1/countries/georgia/tours'), {
      params: Promise.resolve({ slug: 'georgia' }),
    } as never);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      isMock: boolean;
      items: { href: string; display: { price: string; duration: string | null } }[];
    };
    expect(body.isMock).toBe(true);
    expect(body.items).toHaveLength(3);
    for (const t of body.items) {
      expect(t.href).toMatch(/k=tour/);
      expect(t.display.price).toMatch(/₼/);
    }
  });
});
