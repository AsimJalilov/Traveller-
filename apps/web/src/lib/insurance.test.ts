import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  MemoryCache,
  MockInternationalInsuranceProvider,
  MockLocalInsuranceProvider,
  MockTourProvider,
  type InsuranceProvider,
  type InsuranceQuery,
  type TourProvider,
} from '@travelapp/core';
import { getMessages } from '@travelapp/i18n';

vi.mock('server-only', () => ({}));
vi.mock('@travelapp/db', () => ({
  getPrisma: () => ({}),
  insuranceRepo: { publishedRequirement: async () => null },
}));
vi.mock('@/lib/visa', () => ({ getVisaProvider: () => null, getVisaRule: async () => null }));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/currency', () => ({
  userMoney: async (preferred: string | null | undefined) => {
    const currency = preferred ?? 'AZN';
    // 1 EUR = 2 AZN, 1 USD = 1.7 AZN (test rates).
    const azn: Record<string, number> = { AZN: 1, EUR: 2, USD: 1.7 };
    return {
      currency,
      converts: (from: string) => from in azn,
      show: (c: number, from: string) => Math.round((c * (azn[from] ?? 1)) / (azn[currency] ?? 1)),
    };
  },
}));

const { getInsuranceComparison, requirementLine } = await import('./insurance');
const { getTourOffers } = await import('./tours');
const { InsuranceComparison } = await import('@/components/insurance-comparison');

class Counting implements InsuranceProvider {
  calls = 0;
  constructor(private readonly inner: InsuranceProvider) {}
  get name() {
    return this.inner.name;
  }
  get market() {
    return this.inner.market;
  }
  quotesFor(q: InsuranceQuery) {
    this.calls += 1;
    return this.inner.quotesFor(q);
  }
}

const verified = {
  id: 'r1',
  destinationCode: 'DE',
  required: true,
  minMedicalCover: 30_000,
  coverCurrency: 'EUR',
  appliesTo: ['visa_required' as const],
  text: { az: 'Şengen vizası üçün ən azı {amount} tibbi sığorta tələb olunur.' },
  sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
  lastVerifiedAt: new Date(),
  verifiedBy: 'Admin',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const params = {
  countryCode: 'DE',
  startDate: '2027-02-01',
  endDate: '2027-02-07',
  travelers: 1,
  visaType: 'visa_required' as const,
  preferredCurrency: 'EUR',
  locale: 'az' as const,
};

describe('getInsuranceComparison', () => {
  it('second load within the TTL makes no provider calls (AC14)', async () => {
    const a = new Counting(new MockLocalInsuranceProvider());
    const b = new Counting(new MockInternationalInsuranceProvider());
    const cache = new MemoryCache();
    const deps = { providers: () => [a, b], cache, requirement: async () => null };
    const first = await getInsuranceComparison(params, deps);
    const second = await getInsuranceComparison(params, deps);
    expect(a.calls).toBe(1);
    expect(b.calls).toBe(1);
    expect(second.quotes).toEqual(first.quotes);
  });

  it('EUR user on Germany: requirement line, mixed markets, prices in EUR, /go links (AC6, AC12)', async () => {
    const d = await getInsuranceComparison(params, {
      providers: () => [new MockLocalInsuranceProvider(), new MockInternationalInsuranceProvider()],
      cache: undefined,
      requirement: async () => verified,
    });
    expect(d.status).toBe('ok');
    expect(d.requirement?.line).toMatch(/^Şengen vizası üçün ən azı 30.000.€/);
    expect(d.requirement?.sourceUrl).toBe(verified.sourceUrl);
    expect(new Set(d.quotes.map((q) => q.market))).toEqual(new Set(['local', 'international']));
    for (const q of d.quotes) {
      expect(q.currency).toBe('EUR');
      expect(q.approx).toBe(q.market === 'local'); // local mock prices are in AZN
      expect(q.href).toMatch(/^\/go\?.*k=insurance/);
      expect(q.href).toContain(`m=${q.market}`);
    }
    const prices = d.quotes.map((q) => q.priceCents);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
    expect(d.quotes.some((q) => q.meetsRequirement === true)).toBe(true);
    expect(d.quotes.some((q) => q.meetsRequirement === false)).toBe(true);
    expect(d.isMock).toBe(true);
  });

  it('visa-free destination: comparison without requirement line (AC7)', async () => {
    const d = await getInsuranceComparison(
      { ...params, countryCode: 'GE', visaType: 'visa_free' },
      {
        providers: () => [new MockLocalInsuranceProvider()],
        cache: undefined,
        requirement: async () => ({ ...verified, destinationCode: 'GE' }),
      },
    );
    expect(d.quotes.length).toBeGreaterThan(0);
    expect(d.requirement).toBeNull();
    expect(d.quotes.every((q) => q.meetsRequirement === null)).toBe(true);
  });

  it('a stored amount change changes the line (AC11); missing text falls back to i18n', () => {
    expect(requirementLine({ ...verified, minMedicalCover: 50_000 }, 'az')).toMatch(/50.000.€/);
    expect(requirementLine({ ...verified, text: {} }, 'en')).toBe(
      'The visa requires medical travel insurance of at least €30,000.',
    );
    expect(requirementLine({ ...verified, text: { en: 'EN {amount}' } }, 'ru')).toMatch(/^EN /);
  });

  it('one provider throwing → partial; all throwing → error, never throws (AC4, AC13)', async () => {
    const broken: InsuranceProvider = {
      name: 'mock-local',
      market: 'local',
      quotesFor: () => Promise.reject(new Error('down')),
    };
    const partial = await getInsuranceComparison(params, {
      providers: () => [broken, new MockInternationalInsuranceProvider()],
      cache: undefined,
      requirement: async () => null,
    });
    expect(partial.status).toBe('ok');
    expect(partial.failedMarkets).toEqual(['local']);
    expect(partial.quotes.every((q) => q.market === 'international')).toBe(true);
    const all = await getInsuranceComparison(params, {
      providers: () => [broken],
      cache: undefined,
      requirement: async () => {
        throw new Error('db down');
      },
    });
    expect(all.status).toBe('error');
    const misconfigured = await getInsuranceComparison(params, {
      providers: () => {
        throw new Error('Unknown INSURANCE_PROVIDERS');
      },
      cache: undefined,
      requirement: async () => null,
    });
    expect(misconfigured.status).toBe('error');
  });
});

describe('InsuranceComparison (rendered)', () => {
  const render = async (over: Partial<Parameters<typeof getInsuranceComparison>[0]> = {}) => {
    const data = await getInsuranceComparison(
      { ...params, ...over },
      {
        providers: () => [
          new MockLocalInsuranceProvider(),
          new MockInternationalInsuranceProvider(),
        ],
        cache: undefined,
        requirement: async () => verified,
      },
    );
    return renderToStaticMarkup(
      createElement(InsuranceComparison, {
        locale: 'az',
        labels: getMessages('az').insurance,
        data,
        subtitle: '7 günlük səfər üçün, 1 nəfər',
      }),
    );
  };

  it('shows disclaimer, labels, test names, mock notice and no recommendation badge (AC6, AC9, AC10)', async () => {
    const html = await render();
    const l = getMessages('az').insurance;
    expect(html).toContain(l.disclaimer);
    expect(html).toContain('Yerli');
    expect(html).toContain('Beynəlxalq');
    expect(html).toContain('Test Sığorta A');
    expect(html).toContain('Test Insurance C');
    expect(html).toContain(l.mockNotice);
    expect(html).toContain('k=insurance');
    const text = html.replace(/<[^>]+>/g, ' ').toLowerCase();
    for (const banned of ['tövsiyə olunan', 'ən yaxşı', 'ən sərfəli', 'recommended', 'best', '★'])
      expect(text).not.toContain(banned);
    // The disclaimer itself says we do not recommend; no other "tövsiyə" word appears.
    expect(text.split('tövsiyə').length - 1).toBe(1);
  });

  it('renders the error state with the disclaimer still visible (AC13)', async () => {
    const data = await getInsuranceComparison(params, {
      providers: () => [],
      cache: undefined,
      requirement: async () => null,
    });
    const html = renderToStaticMarkup(
      createElement(InsuranceComparison, {
        locale: 'az',
        labels: getMessages('az').insurance,
        data: { ...data, status: 'error' },
        subtitle: '',
      }),
    );
    expect(html).toContain(getMessages('az').insurance.error);
    expect(html).toContain(getMessages('az').insurance.disclaimer);
  });
});

describe('getTourOffers', () => {
  it('top 3 in the user currency with /go?k=tour links, cached per provider', async () => {
    let calls = 0;
    const inner = new MockTourProvider();
    const provider: TourProvider = {
      name: 'mock',
      toursFor: (q) => {
        calls += 1;
        return inner.toursFor(q);
      },
    };
    const cache = new MemoryCache();
    const r = await getTourOffers('GE', 'AZN', { provider: () => provider, cache });
    await getTourOffers('GE', 'AZN', { provider: () => provider, cache });
    expect(calls).toBe(1);
    expect(r?.tours).toHaveLength(3);
    for (const t of r?.tours ?? []) {
      expect(t.currency).toBe('AZN');
      expect(t.approx).toBe(true);
      expect(t.href).toMatch(/^\/go\?.*k=tour/);
    }
    const broken: TourProvider = { name: 'x', toursFor: () => Promise.reject(new Error('down')) };
    expect(
      await getTourOffers('GE', 'AZN', { provider: () => broken, cache: undefined }),
    ).toBeNull();
  });
});
