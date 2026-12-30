import { DESTINATION_AIRPORTS, altConditions, needsReview } from '@travelapp/core';
import { formatMoney, regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle } from '@/lib/api';
import { hasChecklist } from '@/lib/checklist';
import { getCountryBySlug, getGuide } from '@/lib/country';
import { userMoney } from '@/lib/currency';
import { publicRule, viewerPassportCheck } from '@/lib/passport';
import { getVisaRule } from '@/lib/visa';
import { travelMapEnabled } from '@/lib/travel-map/flag';
import { getPrisma, travelMapRepo } from '@travelapp/db';

/**
 * One country: the visa rule for a passport and the travel guide. Public data; with an optional
 * bearer token the daily budget is also shown in the user's currency (guests: AZN).
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/countries/[slug]'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const { slug } = await ctx.params;
  const country = await getCountryBySlug(slug);
  if (!country) return apiError('not_found', 404);
  const q = new URL(req.url).searchParams;
  const passport = (q.get('passport') ?? 'AZ').toUpperCase();
  if (!/^[A-Z]{2}$/.test(passport)) return apiError('invalid_passport', 400);
  const user = await apiOptionalUser(req);
  const locale = apiLocale(req);
  const [rule, guide, money, checklist, pv] = await Promise.all([
    getVisaRule(passport, country.code),
    getGuide(country.code, locale),
    userMoney(user?.currency),
    hasChecklist(passport, country.code),
    viewerPassportCheck(user),
  ]);
  // Passport validity: verified rules only (never verification data); the check is personal.
  const passportRule = pv.countryCode === passport ? pv.rule(country.code) : null;
  const passportCheck =
    user && pv.countryCode === passport && country.code !== passport
      ? (() => {
          const c = pv.countryCheck(country.code);
          return {
            status: c.status,
            latestDay: c.latestDay ?? null,
            idCardOk: c.idCardOk ?? false,
          };
        })()
      : null;
  // Səyahət xəritəm switch (signed in, feature on, not the user's own passport country).
  const ownPassport = user?.passports[0]?.countryCode ?? null;
  const visited =
    user && travelMapEnabled() && country.code !== ownPassport
      ? await travelMapRepo.isVisited(getPrisma(), user.id, country.code)
      : undefined;
  const travelMap =
    visited === undefined ? null : { visited: visited !== null, days: visited?.days ?? null };
  const converts = money.converts('USD');
  const dailyBudget = (usd: number) => {
    const cents = converts ? money.show(usd * 100) : usd * 100;
    const currency = converts ? money.currency : 'USD';
    // Formatted here: Hermes has no az number formats.
    return { cents, currency, formatted: formatMoney(locale, cents, currency) };
  };
  return apiJson({
    code: country.code,
    slug: country.slug,
    flag: country.flag,
    name: regionName(locale, country.code),
    passport,
    /** Arrival airport for the fare calendar (null: no calendar for this country). */
    airport: country.code !== passport ? (DESTINATION_AIRPORTS[country.code] ?? null) : null,
    hasChecklist: checklist,
    passportRule: country.code !== passport ? publicRule(passportRule) : null,
    passportCheck,
    travelMap,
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
    guide: guide
      ? {
          ...guide,
          stale: needsReview(guide.lastVerifiedAt),
          dailyBudget: dailyBudget(guide.avgDailyBudget),
        }
      : null,
  });
}
