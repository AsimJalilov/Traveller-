import { getFreshness } from '@travelapp/core';
import { regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { getChecklistView } from '@/lib/checklist';
import { getCountryBySlug } from '@/lib/country';

/** One checklist: items in the user's language, official links and the user's ticks. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/visa/[slug]'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const country = await getCountryBySlug((await ctx.params).slug);
  if (!country) return apiError('not_found', 404);
  const user = await apiOptionalUser(req);
  const passport = passportOf(user, req);
  const locale = apiLocale(req, user?.locale);
  const view = await getChecklistView(passport, country.code, locale, user?.id ?? null);
  if (!view) return apiError('not_found', 404);
  return apiJson({
    ...view,
    name: regionName(locale, country.code),
    flag: country.flag,
    passport,
    freshness: getFreshness(view.lastVerifiedAt),
  });
}
