'use server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { loadCountryEstimate, type CountryEstimateResult } from '@/lib/search/country-estimate';
import type { RawEstimate } from '@/lib/search/estimate';

export type EstimateActionResult = CountryEstimateResult | { kind: 'rate_limited' };

/** Budget calculator on the country page (debounced by the client). Inputs are not stored. */
export async function estimateAction(
  locale: string,
  slug: string,
  raw: RawEstimate,
): Promise<EstimateActionResult> {
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return { kind: 'rate_limited' };
  const user = await getCurrentUser().catch(() => null);
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  return loadCountryEstimate(
    slug,
    {
      days: typeof raw.days === 'string' ? raw.days : null,
      travelers: typeof raw.travelers === 'string' ? raw.travelers : null,
      style: typeof raw.style === 'string' ? raw.style : null,
      startDate: typeof raw.startDate === 'string' ? raw.startDate : null,
      dailyCustom: typeof raw.dailyCustom === 'string' ? raw.dailyCustom : null,
    },
    {
      user: user ? { homeAirport: user.homeAirport, currency: user.currency, passport } : null,
      passport,
      locale: isLocale(locale) ? locale : 'az',
    },
  );
}
