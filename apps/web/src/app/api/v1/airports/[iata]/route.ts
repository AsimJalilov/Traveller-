import { IATA_CODE } from '@travelapp/core';
import { regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle } from '@/lib/api';
import { airportPage, transitTitle } from '@/lib/airports';

/**
 * One published airport guide (public): terminals, transport with approximate prices and the
 * transit line for the viewer's passport (signed-out → AZ). 404 while it is a draft. Never
 * carries verification dates, verifier names or admin notes.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/airports/[iata]'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const code = (await ctx.params).iata.toUpperCase();
  if (!IATA_CODE.test(code)) return apiError('not_found', 404);
  const user = await apiOptionalUser(req);
  const locale = apiLocale(req, user?.locale);
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const page = await airportPage(code, {
    locale,
    passportCountry: passport,
    userCurrency: user?.currency ?? null,
  });
  if (!page) return apiError('not_found', 404);
  return apiJson({
    ...page.card,
    countryName: regionName(locale, page.card.countryCode),
    passport,
    transitTitle: transitTitle(locale, passport),
  });
}
