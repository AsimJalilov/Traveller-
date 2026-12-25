import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle } from '@/lib/api';
import { getCountryBySlug } from '@/lib/country';
import { toursJson } from '@/lib/insurance-api';
import { getTourOffers } from '@/lib/tours';

/** Up to 3 tours for a country from the tours partner (public). 503 when the partner fails. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/countries/[slug]/tours'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const { slug } = await ctx.params;
  const country = await getCountryBySlug(slug);
  if (!country) return apiError('not_found', 404);
  const user = await apiOptionalUser(req);
  const offers = await getTourOffers(country.code, user?.currency);
  if (!offers) return apiError('unavailable', 503);
  return apiJson({ country: country.code, ...toursJson(offers, apiLocale(req, user?.locale)) });
}
