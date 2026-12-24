import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/visa', () => ({ getVisaProvider: () => ({}) }));
vi.mock('./redis', () => ({ getSearchCache: () => undefined }));
vi.mock('@/lib/currency', () => ({ userMoney: async () => ({}) }));

const { parseSearch, partnerHref, pickSearchParams, searchDefaults } = await import('./search');

const valid = {
  origin: 'gyd',
  departDate: '2027-03-01',
  returnDate: '2027-03-06',
  flexDays: '2',
  budget: '600',
  travelers: '2',
  visa: 'visa_free',
};

describe('search params', () => {
  it('takes the first value of repeated params and ignores unknown ones', () => {
    expect(pickSearchParams({ origin: ['GYD', 'IST'], foo: 'x' })).toMatchObject({ origin: 'GYD' });
    expect(pickSearchParams({ foo: 'x' })).not.toHaveProperty('foo');
  });

  it('defaults to a 5-night trip a month ahead from the home airport', () => {
    expect(searchDefaults('2027-01-10', 'NAJ')).toMatchObject({
      origin: 'NAJ',
      departDate: '2027-02-09',
      returnDate: '2027-02-14',
    });
    expect(searchDefaults('2027-01-10', null).origin).toBe('GYD');
  });

  it('parses a valid search', () => {
    const r = parseSearch(valid, '2027-01-01');
    expect(r).toEqual({
      ok: true,
      params: {
        origin: 'GYD',
        departDate: '2027-03-01',
        returnDate: '2027-03-06',
        flexDays: 2,
        budget: 600,
        travelers: 2,
        visaFilter: 'visa_free',
      },
    });
  });

  it('maps errors to form fields', () => {
    const r = parseSearch({ ...valid, origin: '1', budget: '10', visa: 'nope' }, '2027-01-01');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.origin).toBe('origin_invalid');
      expect(r.errors.budget).toBe('budget_min');
      expect(r.errors.visa).toBe('generic');
    }
    const past = parseSearch({ ...valid, departDate: '2026-01-01', budget: '10' }, '2027-01-01');
    expect(past.ok === false && past.errors).toMatchObject({
      departDate: 'date_in_past',
      budget: 'budget_min',
    });
    expect(parseSearch(valid, '2027-03-05')).toEqual({
      ok: false,
      errors: { departDate: 'date_in_past' },
    });
  });

  it('builds the logged partner redirect link', () => {
    const href = partnerHref(
      'travelpayouts',
      'flight',
      'GE',
      'https://www.aviasales.com/search/X?a=1&b=2',
    );
    const url = new URL(href, 'http://localhost');
    expect(url.pathname).toBe('/go');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      p: 'travelpayouts',
      k: 'flight',
      d: 'GE',
      u: 'https://www.aviasales.com/search/X?a=1&b=2',
    });
  });
});
