import type { TransitRule } from '@travelapp/db';
import type { TransitRuleValues } from '@/components/admin/transit-rule-editor';

const loc = (raw: unknown) => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
  return { az: s('az'), en: s('en'), ru: s('ru'), tr: s('tr') };
};
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');

export const emptyRule = (passport: string, airport?: string): TransitRuleValues => ({
  id: null,
  published: false,
  passportCountryCode: passport,
  placeKind: airport ? 'airport' : 'country',
  areaCode: '',
  countryCode: '',
  airportCode: airport ?? '',
  scenario: 'airside',
  type: '',
  maxHours: '',
  conditions: {},
  conditionsText: loc(null),
  exemptVisas: [],
  exemptResidence: [],
  exemptionText: loc(null),
  etaName: '',
  applyUrl: '',
  validFrom: '',
  validUntil: '',
  sourceUrl: '',
  adminNote: '',
});

export const ruleValues = (r: TransitRule, published: boolean): TransitRuleValues => ({
  id: r.id,
  published,
  passportCountryCode: r.passportCountryCode,
  placeKind: r.placeKind,
  areaCode: r.areaCode ?? '',
  countryCode: r.countryCode ?? '',
  airportCode: r.airportCode ?? '',
  scenario: r.scenario,
  type: r.type ?? '',
  maxHours: r.maxHours === null ? '' : String(r.maxHours),
  conditions: (r.conditions && typeof r.conditions === 'object' ? r.conditions : {}) as Record<
    string,
    boolean
  >,
  conditionsText: loc(r.conditionsText),
  exemptVisas: r.exemptVisas,
  exemptResidence: r.exemptResidence,
  exemptionText: loc(r.exemptionText),
  etaName: r.etaName ?? '',
  applyUrl: r.applyUrl ?? '',
  validFrom: day(r.validFrom),
  validUntil: day(r.validUntil),
  sourceUrl: r.sourceUrl,
  adminNote: r.adminNote ?? '',
});

export const placeLabel = (
  r: Pick<TransitRule, 'placeKind' | 'areaCode' | 'countryCode' | 'airportCode'>,
  schengen: string,
) =>
  r.placeKind === 'area'
    ? schengen
    : r.placeKind === 'airport'
      ? `${r.airportCode} (${r.countryCode})`
      : (r.countryCode ?? '');
