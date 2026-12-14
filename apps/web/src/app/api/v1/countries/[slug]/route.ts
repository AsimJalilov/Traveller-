import { altConditions, needsReview } from '@travelapp/core';
import { regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { getCountryBySlug, getGuide } from '@/lib/country';
import { getVisaRule } from '@/lib/visa';

/** One country: the visa rule for a passport and the travel guide. Public data. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/countries/[slug]'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const { slug } = await ctx.params;
  const country = await getCountryBySlug(slug);
  if (!country) return apiError('not_found', 404);
  const q = new URL(req.url).searchParams;
  const passport = (q.get('passport') ?? 'AZ').toUpperCase();
  if (!/^[A-Z]{2}$/.test(passport)) return apiError('invalid_passport', 400);
  const locale = apiLocale(req);
  const [rule, guide] = await Promise.all([
    getVisaRule(passport, country.code),
    getGuide(country.code, locale),
  ]);
  return apiJson({
    code: country.code,
    slug: country.slug,
    flag: country.flag,
    name: regionName(locale, country.code),
    passport,
    rule: rule
      ? {
          type: rule.type,
          maxStayDays: rule.maxStayDays,
          notes: rule.notes,
          sourceUrl: rule.sourceUrl,
          evisaUrl: rule.evisaUrl,
          lastVerifiedAt: rule.lastVerifiedAt,
          stale: needsReview(rule.lastVerifiedAt),
          altEntry: rule.altEntry
            ? {
                visas: rule.altEntry.visas,
                maxStayDays: rule.altEntry.maxStayDays,
                conditions: altConditions(rule.altEntry, locale),
              }
            : null,
        }
      : null,
    guide: guide ? { ...guide, stale: needsReview(guide.lastVerifiedAt) } : null,
  });
}
