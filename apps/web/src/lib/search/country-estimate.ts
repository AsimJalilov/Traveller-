import 'server-only';
import type { EstimateErrorCode, VisaType } from '@travelapp/core';
import type { Locale } from '@travelapp/i18n';
import { getCountryBySlug, getGuide } from '@/lib/country';
import { getVisaRule } from '@/lib/visa';
import {
  getTripEstimate,
  parseEstimate,
  type EstimateField,
  type EstimateUser,
  type EstimateView,
  type RawEstimate,
} from './estimate';
import { todayUtc } from './search';

export type CountryEstimateResult =
  | { kind: 'not_found' }
  | { kind: 'invalid'; field: EstimateField; code: EstimateErrorCode }
  | { kind: 'unavailable' }
  | {
      kind: 'ok';
      estimate: EstimateView;
      /** Visa rule type for the passport (null = unknown); visa fees are never included. */
      visaType: VisaType | null;
    };

/** Calculator for a country page: 404 for an unknown country, 400 with a field code. */
export async function loadCountryEstimate(
  slug: string,
  raw: RawEstimate,
  opts: { user: (EstimateUser & { passport: string }) | null; passport: string; locale: Locale },
): Promise<CountryEstimateResult> {
  const country = await getCountryBySlug(slug);
  if (!country) return { kind: 'not_found' };
  // Countries without a guide still get flight + hotel; daily costs are never invented.
  const guide = await getGuide(country.code, opts.locale);
  const parsed = parseEstimate(raw, todayUtc());
  if (!parsed.ok) return { kind: 'invalid', field: parsed.field, code: parsed.code };
  const [estimate, rule] = await Promise.all([
    getTripEstimate({
      countryCode: country.code,
      avgDailyUsd: guide?.avgDailyBudget ?? null,
      params: parsed.params,
      user: opts.user,
      locale: opts.locale,
    }),
    getVisaRule(opts.user?.passport ?? opts.passport, country.code),
  ]);
  if (!estimate) return { kind: 'unavailable' };
  return { kind: 'ok', estimate, visaType: rule?.type ?? null };
}
