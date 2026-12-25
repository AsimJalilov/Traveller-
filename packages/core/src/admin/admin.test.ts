import { describe, expect, it } from 'vitest';
import {
  airlineContactInputSchema,
  claimStatusInputSchema,
  countryGuideInputSchema,
  insuranceRequirementInputSchema,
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
  it('builds the third-country entry from the form fields', () => {
    const r = parseForm(visaRuleInputSchema, {
      ...validRule,
      type: 'visa_required',
      maxStayDays: '',
      altVisas: 'us,SCHENGEN',
      altMaxStayDays: '30',
      altConditionsAz: 'Viza çoxdəfəlik olmalıdır.',
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.altEntry).toEqual({
        visas: ['SCHENGEN', 'US'],
        maxStayDays: 30,
        conditions: { az: 'Viza çoxdəfəlik olmalıdır.' },
      });
      expect(r.data).not.toHaveProperty('altVisas');
    }
    const none = parseForm(visaRuleInputSchema, validRule);
    expect(none.ok && none.data.altEntry).toBeNull();
    const bad = parseForm(visaRuleInputSchema, { ...validRule, altVisas: 'XX' });
    expect(bad.ok ? null : bad.errors.altVisas).toBe('altVisas');
    const stayOnly = parseForm(visaRuleInputSchema, { ...validRule, altMaxStayDays: '10' });
    expect(stayOnly.ok ? null : stayOnly.errors.altVisas).toBe('altVisas');
  });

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

describe('compensation admin schemas', () => {
  const contact = {
    carrier: 'tk',
    name: 'Turkish Airlines',
    claimsEmail: ' Claims@Example.COM ',
    claimsUrl: '',
    sourceUrl: 'https://www.turkishairlines.com/en-int/contact',
    lastVerifiedAt: '2026-12-01',
    verifiedBy: 'Admin',
  };
  it('normalizes an airline contact', () => {
    const r = parseForm(airlineContactInputSchema, contact);
    expect(r.ok && r.data).toMatchObject({
      carrier: 'TK',
      claimsEmail: 'claims@example.com',
      claimsUrl: null,
    });
  });
  it('needs an email or a form URL, and a valid source', () => {
    const r = parseForm(airlineContactInputSchema, {
      ...contact,
      claimsEmail: '',
      sourceUrl: 'http://x',
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors).toMatchObject({ claimsEmail: 'contactRequired', sourceUrl: 'sourceUrl' });
    const bad = parseForm(airlineContactInputSchema, { ...contact, claimsEmail: 'not-an-email' });
    expect(!bad.ok && bad.errors.claimsEmail).toBe('email');
  });
  it('requires the received amount when marking paid', () => {
    const missing = parseForm(claimStatusInputSchema, {
      status: 'paid',
      note: '',
      airlineRef: '',
      received: '',
    });
    expect(!missing.ok && missing.errors.received).toBe('amount');
    const ok = parseForm(claimStatusInputSchema, {
      status: 'paid',
      note: '',
      airlineRef: 'R-1',
      received: '400,50',
    });
    expect(ok.ok && ok.data).toMatchObject({ received: 40_050, airlineRef: 'R-1', note: null });
    const neg = parseForm(claimStatusInputSchema, {
      status: 'paid',
      note: '',
      airlineRef: '',
      received: '-5',
    });
    expect(neg.ok).toBe(false);
  });
});

describe('insurance requirement form', () => {
  const base = {
    destinationCode: 'de',
    required: 'on',
    minMedicalCover: '30000',
    coverCurrency: 'eur',
    appliesTo: 'visa_required,evisa',
    textAz: 'Ən azı {amount}.',
    textEn: '',
    textRu: '',
    textTr: '',
    sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
    lastVerifiedAt: '2026-12-20',
    verifiedBy: 'Admin',
  };

  it('parses a valid record (codes upper-cased, empty texts dropped, visa types ordered)', () => {
    const r = parseForm(insuranceRequirementInputSchema, base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toMatchObject({
      destinationCode: 'DE',
      required: true,
      minMedicalCover: 30_000,
      coverCurrency: 'EUR',
      appliesTo: ['evisa', 'visa_required'],
      text: { az: 'Ən azı {amount}.' },
    });
  });

  it('rejects bad amounts, no visa type, non-https sources; unchecked = not required', () => {
    const bad = parseForm(insuranceRequirementInputSchema, {
      ...base,
      minMedicalCover: '0',
      appliesTo: '',
      sourceUrl: 'http://x.test',
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok)
      expect(bad.errors).toMatchObject({
        minMedicalCover: 'minMedicalCover',
        appliesTo: 'appliesTo',
        sourceUrl: 'sourceUrl',
      });
    const off = parseForm(insuranceRequirementInputSchema, { ...base, required: undefined });
    expect(off.ok && off.data.required).toBe(false);
    const unknownType = parseForm(insuranceRequirementInputSchema, { ...base, appliesTo: 'x' });
    expect(unknownType.ok).toBe(false);
  });
});
