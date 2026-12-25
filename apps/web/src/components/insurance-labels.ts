import type { Messages } from '@travelapp/i18n';

/** The only message keys the client needs (the server picks them, see `insuranceLabels`). */
export const INSURANCE_CLIENT_KEYS = [
  'title',
  'disclaimer',
  'local',
  'international',
  'market',
  'insurer',
  'cover',
  'medical',
  'schengenValid',
  'deductible',
  'price',
  'yes',
  'no',
  'unknown',
  'terms',
  'termsAria',
  'approxHint',
  'filterSchengen',
  'minCover',
  'allCovers',
  'sortLabel',
  'sortPrice',
  'sortCover',
  'count',
  'meetsRequirement',
  'belowRequirement',
  'checkRequirement',
  'source',
  'buy',
  'buyAria',
  'go',
  'ruleColumn',
  'empty',
  'changeDates',
  'noMatch',
  'clearFilters',
  'partialError',
  'error',
  'retry',
  'mockNotice',
  'showMore',
  'tableCaption',
  'sponsored',
] as const;
export type InsuranceLabels = Pick<Messages['insurance'], (typeof INSURANCE_CLIENT_KEYS)[number]>;

export function insuranceLabels(m: Messages['insurance']): InsuranceLabels {
  return Object.fromEntries(INSURANCE_CLIENT_KEYS.map((k) => [k, m[k]])) as InsuranceLabels;
}
