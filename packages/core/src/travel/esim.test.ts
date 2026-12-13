import { describe, expect, it } from 'vitest';
import { buildAffiliateUrl } from './affiliate';
import { createEsimProvider, MockEsimProvider, pickEsimPlans, type EsimPlan } from './esim';

const plan = (id: string, dataGb: number | null, days: number, price: number): EsimPlan => ({
  id,
  provider: 'mock',
  countryCode: 'GE',
  name: id,
  dataGb,
  validityDays: days,
  priceCents: price,
  currency: 'USD',
  bookingUrl: 'https://example.com/esim',
});

describe('MockEsimProvider', () => {
  it('returns stable plans with allowed affiliate links', async () => {
    const p = new MockEsimProvider();
    const a = await p.plansFor('ge');
    expect(a).toEqual(await p.plansFor('GE'));
    expect(a.length).toBeGreaterThan(0);
    for (const x of a) {
      expect(x.countryCode).toBe('GE');
      expect(x.priceCents).toBeGreaterThan(0);
      expect(buildAffiliateUrl(x.provider, x.bookingUrl)).not.toBeNull();
    }
    expect(await p.plansFor('nope')).toEqual([]);
  });

  it('factory defaults to mock and refuses a real provider without a key', () => {
    expect(createEsimProvider({}).name).toBe('mock');
    expect(() => createEsimProvider({ ESIM_PROVIDER: 'travelpayouts' })).toThrow(
      /TRAVELPAYOUTS_TOKEN/,
    );
    expect(() => createEsimProvider({ ESIM_PROVIDER: 'x' })).toThrow(/Unknown/);
  });
});

describe('pickEsimPlans', () => {
  const plans = [
    plan('a', 1, 7, 450),
    plan('b', 3, 15, 900),
    plan('c', 10, 30, 2100),
    plan('u', null, 7, 2900),
  ];

  it('keeps plans covering the trip, cheapest first, and marks best value per GB', () => {
    const r = pickEsimPlans(plans, 10);
    expect(r.map((p) => p.id)).toEqual(['b', 'c']);
    expect(r.find((p) => p.bestValue)?.id).toBe('c');
  });

  it('falls back to the longest plans when none cover the trip', () => {
    expect(pickEsimPlans(plans, 60).map((p) => p.id)).toEqual(['c']);
  });

  it('limits results and ignores invalid plans', () => {
    const r = pickEsimPlans([...plans, plan('bad', 1, 0, 100)], undefined, 2);
    expect(r.map((p) => p.id)).toEqual(['a', 'b']);
  });
});
