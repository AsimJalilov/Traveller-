import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, STYLE_FACTORS } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { loadCountryEstimate } from '@/lib/search/country-estimate';
import { siteUrl } from '@/lib/seo';

/**
 * Budget calculator for a country: flight + style hotel + daily costs, an estimate in the
 * user's currency (guests: AZN, home airport GYD). Public; a bearer token is optional.
 * Countries without a guide get no daily line (`dailyCents: null`) unless `dailyCustom`
 * (per person per day, user currency) is sent. 404 only for an unknown country.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/countries/[slug]/estimate'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const { slug } = await ctx.params;
  const user = await apiOptionalUser(req);
  const q = new URL(req.url).searchParams;
  const passport = passportOf(user, req);
  const result = await loadCountryEstimate(
    slug,
    {
      days: q.get('days'),
      travelers: q.get('travelers'),
      style: q.get('style'),
      startDate: q.get('startDate'),
      dailyCustom: q.get('dailyCustom'),
    },
    {
      user: user ? { homeAirport: user.homeAirport, currency: user.currency, passport } : null,
      passport,
      locale: apiLocale(req, user?.locale),
    },
  );
  switch (result.kind) {
    case 'not_found':
      return apiError('not_found', 404);
    case 'invalid':
      return NextResponse.json(
        { error: 'invalid', field: result.field, code: result.code },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    case 'unavailable':
      return apiError('unavailable', 503);
    case 'ok': {
      const site = siteUrl();
      const e = result.estimate;
      return apiJson({
        ...e,
        passport,
        factors: STYLE_FACTORS,
        visaType: result.visaType,
        visaFree: result.visaType === 'visa_free',
        visaFeeIncluded: false,
        visa: {
          type: result.visaType,
          visaFree: result.visaType === 'visa_free',
          feeIncluded: false,
        },
        estimate: true,
        flight: e.flight ? { ...e.flight, href: site + e.flight.href } : null,
        hotel: e.hotel ? { ...e.hotel, href: site + e.hotel.href } : null,
        searchHref: site + e.searchHref,
      });
    }
  }
}
