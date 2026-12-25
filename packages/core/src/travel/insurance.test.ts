import { describe, expect, it } from 'vitest';
import { affiliateKindOf, buildAffiliateUrl } from './affiliate';
import {
  INSURANCE_REQUIREMENT_DRAFT,
  MockInternationalInsuranceProvider,
  MockLocalInsuranceProvider,
  compareInsurance,
  coverDays,
  createInsuranceProviders,
  defaultInsuranceWindow,
  filterInsurance,
  insuranceCoverOptions,
  mergeInsurance,
  parseCoverThreshold,
  parseInsuranceWindow,
  requirementApplies,
  settleInsurance,
  type InsuranceProvider,
  type InsuranceProviderResult,
  type InsuranceQuote,
} from './insurance';
import { MockTourProvider, createTourProvider, pickTours, type TourOffer } from './tours';

const quote = (id: string, over: Partial<InsuranceQuote> = {}): InsuranceQuote => ({
  id,
  provider: 'p',
  market: 'local',
  insurerName: `Test ${id}`,
  planName: 'Plan',
  coverAmount: 30_000,
  coverCurrency: 'EUR',
  medical: true,
  schengenValid: true,
  deductible: null,
  deductibleCurrency: null,
  priceCents: 1000,
  currency: 'EUR',
  termsUrl: 'https://example.com/terms',
  bookingUrl: 'https://example.com/buy',
  ...over,
});

const local: InsuranceProviderResult = {
  provider: 'mock-local',
  market: 'local',
  quotes: [
    quote('a', { priceCents: 3000, coverAmount: 50_000 }),
    quote('b', { priceCents: 1500, coverAmount: 15_000, schengenValid: false }),
  ],
};
const international: InsuranceProviderResult = {
  provider: 'mock-international',
  market: 'international',
  quotes: [
    quote('c', { market: 'international', priceCents: 2000, coverAmount: 100_000 }),
    quote('d', {
      market: 'international',
      priceCents: 1200,
      coverAmount: 50_000,
      coverCurrency: 'USD',
      schengenValid: null,
    }),
  ],
};
const REQ = { minMedicalCover: 30_000, coverCurrency: 'EUR' };
const q = {
  destinationCode: 'DE',
  startDate: '2027-02-01',
  endDate: '2027-02-07',
  travelers: 2,
  currency: 'EUR',
};

describe('compareInsurance', () => {
  it('merges local and international quotes, each keeps its market (AC1)', () => {
    const r = compareInsurance([local, international], { requirement: null });
    expect(r.quotes.map((x) => [x.id, x.market])).toEqual([
      ['d', 'international'],
      ['b', 'local'],
      ['c', 'international'],
      ['a', 'local'],
    ]);
    expect(r.total).toBe(4);
    expect(r.failedMarkets).toEqual([]);
  });

  it('sorts by price ascending (default) and by cover descending with price ties (AC1)', () => {
    const byCover = compareInsurance([local, international], { requirement: null, sort: 'cover' });
    // 50 000 twice: the cheaper one (d, 12.00) first.
    expect(byCover.quotes.map((x) => x.id)).toEqual(['c', 'd', 'a', 'b']);
  });

  it('never adds a recommendation field (AC1, AC9)', () => {
    const r = compareInsurance([local, international], { requirement: REQ });
    for (const x of r.quotes) {
      const keys = Object.keys(x).join(' ').toLowerCase();
      expect(keys).not.toMatch(/recommend|best|rank|featured|sponsor|highlight/);
      expect(Object.keys(x).sort()).toEqual(
        [...Object.keys(quote('x')), 'meetsRequirement'].sort(),
      );
    }
  });

  it('Schengen-only drops false and unknown; min cover drops lower and other currencies (AC2)', () => {
    const merged = mergeInsurance([local, international], null).quotes;
    expect(filterInsurance(merged, { schengenOnly: true }).map((x) => x.id)).toEqual(['c', 'a']);
    expect(
      filterInsurance(merged, { minCover: { amount: 50_000, currency: 'EUR' } }).map((x) => x.id),
    ).toEqual(['c', 'a']);
    expect(
      filterInsurance(merged, { minCover: { amount: 50_000, currency: 'USD' } }).map((x) => x.id),
    ).toEqual(['d']);
    expect(
      filterInsurance([quote('n', { coverAmount: null })], {
        minCover: { amount: 1, currency: 'EUR' },
      }),
    ).toEqual([]);
  });

  it('meetsRequirement: true/false for EUR covers, null for other currencies or no rule (AC3)', () => {
    const withRule = mergeInsurance([local, international], REQ).quotes;
    const by = Object.fromEntries(withRule.map((x) => [x.id, x.meetsRequirement]));
    expect(by).toEqual({ a: true, b: false, c: true, d: null });
    const noMedical = mergeInsurance(
      [{ ...local, quotes: [quote('m', { medical: false, coverAmount: 99_000 })] }],
      REQ,
    ).quotes;
    expect(noMedical[0]?.meetsRequirement).toBe(false);
    for (const x of mergeInsurance([local, international], null).quotes)
      expect(x.meetsRequirement).toBeNull();
  });

  it('one provider failing keeps the other market and reports the failed one (AC4)', () => {
    const r = compareInsurance([{ ...local, quotes: null }, international], { requirement: null });
    expect(r.quotes.every((x) => x.market === 'international')).toBe(true);
    expect(r.quotes).toHaveLength(2);
    expect(r.failedMarkets).toEqual(['local']);
    expect(r.allFailed).toBe(false);
    const all = compareInsurance(
      [
        { ...local, quotes: null },
        { ...international, quotes: null },
      ],
      { requirement: null },
    );
    expect(all.allFailed).toBe(true);
    expect(all.failedMarkets).toEqual(['local', 'international']);
  });

  it('drops quotes with no positive price or no terms link', () => {
    const r = mergeInsurance(
      [
        {
          ...local,
          quotes: [
            quote('ok'),
            quote('free', { priceCents: 0 }),
            quote('neg', { priceCents: -5 }),
            quote('noterms', { termsUrl: '' }),
          ],
        },
      ],
      null,
    );
    expect(r.quotes.map((x) => x.id)).toEqual(['ok']);
  });

  it('settleInsurance turns a throwing provider into a failed result', async () => {
    const broken: InsuranceProvider = {
      name: 'broken',
      market: 'local',
      quotesFor: () => Promise.reject(new Error('down')),
    };
    const errors: string[] = [];
    const r = await settleInsurance(
      [broken, new MockInternationalInsuranceProvider()],
      (p) => p.quotesFor(q),
      (name) => errors.push(name),
    );
    expect(r[0]).toEqual({ provider: 'broken', market: 'local', quotes: null });
    expect(r[1]?.quotes?.length).toBeGreaterThan(0);
    expect(errors).toEqual(['broken']);
  });
});

describe('insurance providers', () => {
  it('factory returns the two mocks by default; unknown names throw (AC5)', () => {
    const ps = createInsuranceProviders({});
    expect(ps.map((p) => [p.name, p.market])).toEqual([
      ['mock-local', 'local'],
      ['mock-international', 'international'],
    ]);
    expect(createInsuranceProviders({ INSURANCE_PROVIDERS: 'mock-local' })).toHaveLength(1);
    expect(() => createInsuranceProviders({ INSURANCE_PROVIDERS: 'mock-local,acme' })).toThrow(
      /Unknown/,
    );
  });

  it('mocks are deterministic, use only test names and allowed partner links (AC10)', async () => {
    for (const p of [new MockLocalInsuranceProvider(), new MockInternationalInsuranceProvider()]) {
      const a = await p.quotesFor(q);
      expect(a).toEqual(await p.quotesFor(q));
      expect(a.length).toBeGreaterThan(1);
      for (const x of a) {
        expect(x.insurerName).toMatch(/^Test (Sığorta|Insurance) [A-Z]$/);
        expect(x.market).toBe(p.market);
        expect(x.priceCents).toBeGreaterThan(0);
        expect(buildAffiliateUrl(x.provider, x.bookingUrl)).not.toBeNull();
        expect(x.termsUrl).toMatch(/^https:\/\//);
      }
      expect(await p.quotesFor({ ...q, destinationCode: 'nope' })).toEqual([]);
    }
    const all = [
      ...(await new MockLocalInsuranceProvider().quotesFor(q)),
      ...(await new MockInternationalInsuranceProvider().quotesFor(q)),
    ];
    // Covers above and below 30 000 EUR, and some deductibles not given.
    expect(all.some((x) => x.coverCurrency === 'EUR' && (x.coverAmount ?? 0) < 30_000)).toBe(true);
    expect(all.some((x) => x.coverCurrency === 'EUR' && (x.coverAmount ?? 0) > 30_000)).toBe(true);
    expect(all.some((x) => x.deductible === null)).toBe(true);
  });

  it('prices grow with days and travellers', async () => {
    const p = new MockLocalInsuranceProvider();
    const one = await p.quotesFor({ ...q, travelers: 1 });
    const two = await p.quotesFor({ ...q, travelers: 2 });
    expect(two[0]?.priceCents).toBeGreaterThan(one[0]?.priceCents ?? 0);
    expect(coverDays('2027-02-01', '2027-02-07')).toBe(7);
    expect(coverDays('2027-02-01', '2027-02-01')).toBe(1);
  });
});

describe('requirement and query helpers', () => {
  const req = {
    required: true,
    minMedicalCover: 30_000,
    coverCurrency: 'EUR',
    appliesTo: ['visa_required' as const],
    verifiedBy: 'admin@test',
  };

  it('applies only to verified records and the listed visa types, never visa-free', () => {
    expect(requirementApplies(req, 'visa_required')).toBe(true);
    expect(requirementApplies(req, 'visa_free')).toBe(false);
    expect(requirementApplies(req, 'evisa')).toBe(false);
    expect(requirementApplies(req, null)).toBe(false);
    expect(
      requirementApplies({ ...req, verifiedBy: INSURANCE_REQUIREMENT_DRAFT }, 'visa_required'),
    ).toBe(false);
    expect(requirementApplies({ ...req, required: false }, 'visa_required')).toBe(false);
    expect(requirementApplies(null, 'visa_required')).toBe(false);
  });

  it('cover chips come from the offers, per currency', () => {
    const all = [
      ...(local.quotes ?? []),
      ...(international.quotes ?? []),
      quote('x', { coverAmount: null }),
    ];
    // One currency only: the majority (EUR) by default…
    expect(insuranceCoverOptions(all)).toEqual([
      { amount: 15_000, currency: 'EUR' },
      { amount: 50_000, currency: 'EUR' },
      { amount: 100_000, currency: 'EUR' },
    ]);
    // …or the requirement currency when offers use it; unknown preference falls back.
    expect(insuranceCoverOptions(all, 'usd')).toEqual([{ amount: 50_000, currency: 'USD' }]);
    expect(insuranceCoverOptions(all, 'GBP').every((c) => c.currency === 'EUR')).toBe(true);
    expect(insuranceCoverOptions([])).toEqual([]);
    expect(parseCoverThreshold('30000', null)).toEqual({ amount: 30_000, currency: 'EUR' });
    expect(parseCoverThreshold('30000', 'usd')).toEqual({ amount: 30_000, currency: 'USD' });
    expect(parseCoverThreshold('x', 'EUR')).toBeNull();
    expect(parseCoverThreshold('0', 'EUR')).toBeNull();
  });

  it('cover window: defaults to 7 days from today + 14 and validates input', () => {
    const today = '2026-12-25';
    expect(defaultInsuranceWindow(today)).toEqual({
      startDate: '2027-01-08',
      endDate: '2027-01-14',
    });
    expect(parseInsuranceWindow({}, today)).toEqual({
      ok: true,
      startDate: '2027-01-08',
      endDate: '2027-01-14',
      travelers: 1,
    });
    expect(parseInsuranceWindow({ start: '2027-03-01', travelers: '3' }, today)).toEqual({
      ok: true,
      startDate: '2027-03-01',
      endDate: '2027-03-07',
      travelers: 3,
    });
    expect(parseInsuranceWindow({ start: '2026-12-01' }, today)).toEqual({
      ok: false,
      field: 'start',
    });
    expect(parseInsuranceWindow({ start: '2027-03-01', end: '2027-02-01' }, today)).toEqual({
      ok: false,
      field: 'end',
    });
    expect(parseInsuranceWindow({ start: '2027-01-01', end: '2027-12-01' }, today)).toEqual({
      ok: false,
      field: 'end',
    });
    expect(parseInsuranceWindow({ travelers: '0' }, today)).toEqual({
      ok: false,
      field: 'travelers',
    });
    expect(parseInsuranceWindow({ travelers: '10' }, today)).toEqual({
      ok: false,
      field: 'travelers',
    });
  });

  it('affiliate kinds include insurance and tour', () => {
    expect(affiliateKindOf('insurance')).toBe('insurance');
    expect(affiliateKindOf('tour')).toBe('tour');
    expect(affiliateKindOf('esim')).toBe('esim');
    expect(affiliateKindOf('nope')).toBe('flight');
    expect(affiliateKindOf(null)).toBe('flight');
  });
});

const tour = (id: string, over: Partial<TourOffer> = {}): TourOffer => ({
  id,
  provider: 'mock',
  title: id,
  durationHours: 2,
  rating: 4.5,
  reviewCount: 10,
  priceCents: 1000,
  currency: 'USD',
  bookingUrl: 'https://example.com/t',
  ...over,
});

describe('tours', () => {
  it('factory as eSIM: mock by default, refuses travelpayouts without a key (AC5)', () => {
    expect(createTourProvider({}).name).toBe('mock');
    expect(() => createTourProvider({ TOURS_PROVIDER: 'travelpayouts' })).toThrow(
      /TRAVELPAYOUTS_TOKEN/,
    );
    expect(() => createTourProvider({ TOURS_PROVIDER: 'x' })).toThrow(/Unknown/);
  });

  it('mock tours are stable with allowed partner links', async () => {
    const p = new MockTourProvider();
    const a = await p.toursFor({ destinationCode: 'ge', currency: 'USD' });
    expect(a).toEqual(await p.toursFor({ destinationCode: 'GE', currency: 'USD' }));
    for (const x of a) expect(buildAffiliateUrl(x.provider, x.bookingUrl)).not.toBeNull();
    expect(await p.toursFor({ destinationCode: '1', currency: 'USD' })).toEqual([]);
  });

  it('pickTours: rating desc, reviews desc, price asc, at most 3, unrated last', () => {
    const r = pickTours([
      tour('unrated', { rating: null, reviewCount: null, priceCents: 1 }),
      tour('a', { rating: 4.8, reviewCount: 5 }),
      tour('b', { rating: 4.8, reviewCount: 50 }),
      tour('c', { rating: 4.2, priceCents: 900 }),
      tour('d', { rating: 4.2, priceCents: 500 }),
      tour('free', { priceCents: 0, rating: 5 }),
    ]);
    expect(r.map((x) => x.id)).toEqual(['b', 'a', 'd']);
    expect(pickTours([tour('u', { rating: null }), tour('r')]).map((x) => x.id)).toEqual([
      'r',
      'u',
    ]);
  });
});
