import { describe, expect, it } from 'vitest';
import {
  canPublishTransitRule,
  deserializeHeldVisas,
  isPublishedTransitRule,
  isTransitDraftMarker,
  parseHeldVisasInput,
  serializeHeldVisas,
  toPublicTransitRule,
  transitRuleInputSchema,
  transitSourceCheck,
  transitValidityOverlaps,
  type TransitRuleRecord,
} from './rules';

const row = (p: Partial<TransitRuleRecord> = {}): TransitRuleRecord => ({
  passportCountryCode: 'UZ',
  placeKind: 'area',
  areaCode: 'SCHENGEN',
  countryCode: null,
  airportCode: null,
  scenario: 'airside',
  type: 'airside_visa_required',
  maxHours: null,
  conditions: {},
  conditionsText: null,
  exemptVisas: ['US'],
  exemptResidence: [],
  exemptionText: null,
  etaName: null,
  applyUrl: null,
  validFrom: null,
  validUntil: null,
  sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
  verifiedBy: 'Admin',
  ...p,
});

describe('transit rule visibility', () => {
  it('drafts, untyped rules and wikipedia sources are never published', () => {
    expect(isTransitDraftMarker('seed-draft')).toBe(true);
    expect(isTransitDraftMarker('draft:agent')).toBe(true);
    expect(isTransitDraftMarker('Aysel')).toBe(false);
    expect(isPublishedTransitRule(row())).toBe(true);
    expect(isPublishedTransitRule(row({ verifiedBy: 'seed-draft' }))).toBe(false);
    expect(isPublishedTransitRule(row({ type: null }))).toBe(false);
    expect(isPublishedTransitRule(row({ sourceUrl: '' }))).toBe(false);
    expect(isPublishedTransitRule(row({ sourceUrl: 'https://en.wikipedia.org/wiki/X' }))).toBe(
      false,
    );
    expect(toPublicTransitRule(row({ verifiedBy: 'seed-draft' }))).toBeNull();
  });

  it('public shape has no verification data and day strings', () => {
    const p = toPublicTransitRule(row({ validFrom: new Date('2027-01-01T00:00:00Z') }));
    expect(p).toMatchObject({ validFrom: '2027-01-01', exemptVisas: ['US'] });
    expect(p).not.toHaveProperty('verifiedBy');
    expect(p).not.toHaveProperty('lastVerifiedAt');
  });
});

describe('canPublishTransitRule', () => {
  it('needs a type, an allowed https source and all languages when text is set', () => {
    expect(canPublishTransitRule(row())).toEqual([]);
    expect(canPublishTransitRule(row({ type: null, sourceUrl: '' }))).toEqual([
      { code: 'missingType' },
      { code: 'missingSource' },
    ]);
    expect(canPublishTransitRule(row({ sourceUrl: 'https://www.vfsglobal.com/x' }))).toEqual([
      { code: 'sourceRefused', reason: 'blocked' },
    ]);
    expect(canPublishTransitRule(row({ sourceUrl: 'https://az.wikipedia.org/wiki/X' }))).toEqual([
      { code: 'sourceRefused', reason: 'wikipedia' },
    ]);
    expect(canPublishTransitRule(row({ sourceUrl: 'https://example.org/x' }))).toEqual([
      { code: 'sourceRefused', reason: 'notAllowed' },
    ]);
    expect(
      canPublishTransitRule(row({ sourceUrl: 'https://www.canada.ca/x' }), [
        { host: 'www.canada.ca', sourceKind: 'national_gov' },
      ]),
    ).toEqual([]);
    expect(canPublishTransitRule(row({ conditionsText: { az: 'x', en: 'y' } }))).toEqual([
      { code: 'missingLanguage', field: 'conditionsText', locale: 'ru' },
      { code: 'missingLanguage', field: 'conditionsText', locale: 'tr' },
    ]);
  });

  it('source check refuses booking paths', () => {
    expect(transitSourceCheck('https://www.gov.uk/book-an-appointment')).toEqual({
      ok: false,
      reason: 'bookingPath',
    });
  });
});

describe('transitRuleInputSchema', () => {
  const base = {
    passportCountryCode: 'uz',
    placeKind: 'area',
    areaCode: 'SCHENGEN',
    scenario: 'airside',
    type: 'airside_visa_required',
    sourceUrl: '',
  };
  it('accepts a draft without type or source', () => {
    const r = transitRuleInputSchema.safeParse({ ...base, type: '' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ passportCountryCode: 'UZ', type: null });
  });
  it('checks place fields, scenario fit and max hours', () => {
    const issues = (v: Record<string, unknown>) => {
      const r = transitRuleInputSchema.safeParse(v);
      return r.success ? [] : r.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
    };
    expect(issues({ ...base, placeKind: 'airport' })).toContain('airportCode:place');
    expect(issues({ ...base, type: 'landside_visa_required' })).toContain('type:scenarioMismatch');
    expect(issues({ ...base, scenario: 'landside', type: 'visa_free_transit_hours' })).toContain(
      'maxHours:required',
    );
    expect(issues({ ...base, sourceUrl: 'https://en.wikipedia.org/wiki/A' })).toContain(
      'sourceUrl:wikipedia',
    );
    expect(issues({ ...base, validFrom: '2027-02-01', validUntil: '2027-01-01' })).toContain(
      'validUntil:dateOrder',
    );
  });
});

describe('held visas', () => {
  it('round-trips and "none" clears the lists', () => {
    const h = parseHeldVisasInput({ visas: ['US', 'SCHENGEN'], residence: ['EEA'] });
    expect(h).toEqual({ visas: ['SCHENGEN', 'US'], residence: ['EEA'], none: false });
    if (!h) throw new Error('expected held visas');
    expect(deserializeHeldVisas(serializeHeldVisas(h))).toEqual(h);
    expect(parseHeldVisasInput({ visas: ['US'], none: true })).toEqual({
      visas: [],
      residence: [],
      none: true,
    });
    expect(parseHeldVisasInput({ visas: ['XX'] })).toBeNull();
    expect(deserializeHeldVisas('not json')).toBeNull();
  });
});

describe('transitValidityOverlaps', () => {
  it('open ranges overlap everything; disjoint ranges do not', () => {
    expect(
      transitValidityOverlaps(
        { validFrom: null, validUntil: null },
        { validFrom: '2027-01-01', validUntil: null },
      ),
    ).toBe(true);
    expect(
      transitValidityOverlaps(
        { validFrom: null, validUntil: '2026-12-31' },
        { validFrom: '2027-01-01', validUntil: null },
      ),
    ).toBe(false);
  });
});
