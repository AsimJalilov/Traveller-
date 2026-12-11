import { describe, expect, it } from 'vitest';
import {
  countryGuideInputSchema,
  isAdminEmail,
  parseAdminEmails,
  parseForm,
  visaRuleInputSchema,
} from './admin';

describe('admin emails', () => {
  it('parses comma/space separated lists case-insensitively', () => {
    expect([...parseAdminEmails(' A@x.com, b@y.com;c@z.com  nope ')]).toEqual([
      'a@x.com',
      'b@y.com',
      'c@z.com',
    ]);
  });
  it('matches emails', () => {
    expect(isAdminEmail('A@X.com', 'a@x.com')).toBe(true);
    expect(isAdminEmail('a@x.com', '')).toBe(false);
    expect(isAdminEmail(null, 'a@x.com')).toBe(false);
  });
});

const validRule = {
  passportCountryCode: 'az',
  destinationCode: 'ge',
  type: 'visa_free',
  maxStayDays: '90',
  notes: '',
  evisaUrl: '',
  sourceUrl: 'https://www.mfa.gov.ge/en',
  lastVerifiedAt: '2026-12-01',
  verifiedBy: 'Admin',
};

describe('visaRuleInputSchema', () => {
  it('normalizes valid input', () => {
    const r = parseForm(visaRuleInputSchema, validRule);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toMatchObject({
        passportCountryCode: 'AZ',
        destinationCode: 'GE',
        maxStayDays: 90,
        notes: null,
        evisaUrl: null,
      });
      expect(r.data.lastVerifiedAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    }
  });

  it('allows an empty max stay', () => {
    const r = parseForm(visaRuleInputSchema, { ...validRule, maxStayDays: '' });
    expect(r.ok && r.data.maxStayDays).toBe(null);
  });

  it.each([
    [{ sourceUrl: 'http://insecure.gov' }, 'sourceUrl', 'sourceUrl'],
    [{ sourceUrl: '' }, 'sourceUrl', 'sourceUrl'],
    [{ type: 'maybe' }, 'type', 'invalid'],
    [{ maxStayDays: '-3' }, 'maxStayDays', 'maxStayDays'],
    [{ maxStayDays: '1.5' }, 'maxStayDays', 'maxStayDays'],
    [{ lastVerifiedAt: '2999-01-01' }, 'lastVerifiedAt', 'futureDate'],
    [{ lastVerifiedAt: 'yesterday' }, 'lastVerifiedAt', 'date'],
    [{ verifiedBy: ' ' }, 'verifiedBy', 'verifiedBy'],
    [{ destinationCode: 'AZ' }, 'destinationCode', 'sameCountry'],
    [{ evisaUrl: 'javascript:alert(1)' }, 'evisaUrl', 'url'],
  ])('rejects %o', (patch, field, code) => {
    const r = parseForm(visaRuleInputSchema, { ...validRule, ...patch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[field]).toBe(code);
  });
});

describe('countryGuideInputSchema', () => {
  const valid = {
    countryCode: 'ge',
    currency: 'gel',
    avgDailyBudget: '35',
    safety: '4',
    language: 'Georgian',
    plugType: 'c, f',
    tipsAz: 'Bir\n\n  İki  ',
    tipsEn: 'One',
    tipsRu: '',
    tipsTr: '',
    sourceUrl: 'https://gnta.ge',
    lastVerifiedAt: '2026-12-01',
    verifiedBy: 'Admin',
  };

  it('splits tips by line and normalizes codes', () => {
    const r = parseForm(countryGuideInputSchema, valid);
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(r.data).toMatchObject({
        countryCode: 'GE',
        currency: 'GEL',
        plugType: 'C, F',
        tipsAz: ['Bir', 'İki'],
        tipsRu: [],
      });
  });

  it.each([
    [{ safety: '6' }, 'safety'],
    [{ avgDailyBudget: '0' }, 'avgDailyBudget'],
    [{ plugType: 'Z' }, 'plugType'],
    [{ currency: 'EURO' }, 'currency'],
  ])('rejects %o', (patch, field) => {
    const r = parseForm(countryGuideInputSchema, { ...valid, ...patch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[field]).toBe(field);
  });
});
