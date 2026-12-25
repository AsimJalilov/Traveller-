import { NextResponse } from 'next/server';
import { parseInsuranceWindow } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { getCountryBySlug } from '@/lib/country';
import { getInsuranceComparison } from '@/lib/insurance';
import { insuranceFiltersOf, insuranceJson } from '@/lib/insurance-api';
import { todayUtc } from '@/lib/search/search';
import { getVisaRule } from '@/lib/visa';

/**
 * Insurance comparison for a country (public; a bearer token only sets the currency and
 * passport). `start`/`end` (YYYY-MM-DD) and `travelers` default to the country page's 7-day
 * window; `schengenOnly=1`, `minCover` + `minCoverCurrency`, `sort=price|cover`.
 * Every provider failing → `status: "error"` with no rows (still 200, like the page).
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/countries/[slug]/insurance'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const { slug } = await ctx.params;
  const country = await getCountryBySlug(slug);
  if (!country) return apiError('not_found', 404);
  const q = new URL(req.url).searchParams;
  const win = parseInsuranceWindow(
    { start: q.get('start'), end: q.get('end'), travelers: q.get('travelers') },
    todayUtc(),
  );
  if (!win.ok)
    return NextResponse.json(
      { error: 'invalid', field: win.field },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  const user = await apiOptionalUser(req);
  const locale = apiLocale(req, user?.locale);
  const rule = await getVisaRule(passportOf(user, req), country.code).catch(() => null);
  const data = await getInsuranceComparison({
    countryCode: country.code,
    startDate: win.startDate,
    endDate: win.endDate,
    travelers: win.travelers,
    visaType: rule?.type ?? null,
    preferredCurrency: user?.currency,
    locale,
  });
  return apiJson({
    country: country.code,
    visaType: rule?.type ?? null,
    ...insuranceJson(data, insuranceFiltersOf(q), locale),
  });
}
