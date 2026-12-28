import { REQUEST_LIMITS } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { parseTipParams, submitTip, travelTipsEnabled, visaFor } from '@/lib/travel-tips';
import { apiTips, submitResponse, tipRoute } from '@/lib/travel-tips-api';
import { apiTipDetail } from '@/lib/travel-tips-api';

/**
 * Published tips (works signed out): `?country&city&category&lang&q&sort&cursor&locale`.
 * `sort=relevance|helpful|new` (relevance needs `q`). With `country` also `cities` (top 8).
 */
export async function GET(req: Request) {
  if (!travelTipsEnabled()) return apiError('not_found', 404);
  const throttled = await apiThrottle();
  if (throttled) return throttled;
  const user = await apiOptionalUser(req);
  if (!user && !(await withinLimit(REQUEST_LIMITS.travelTipListIp, `ip:${await clientIp()}`)))
    return apiError('rate_limited', 429);
  const sp = new URL(req.url).searchParams;
  const p = parseTipParams(Object.fromEntries(sp));
  if (p.queryTooLong) return apiError('query_invalid', 400);
  const locale = apiLocale(req, user?.locale);
  const db = getPrisma();
  const r = await travelTipRepo.listTips(
    db,
    {
      country: p.country,
      cityKey: p.city,
      category: p.category,
      language: p.lang,
      terms: p.terms,
      sort: p.sort,
      cursor: sp.get('cursor'),
    },
    { userId: user?.id ?? null },
  );
  const visa = await visaFor(passportOf(user, req), r.items);
  return apiJson({
    items: apiTips(r.items, locale, visa, p.terms),
    total: r.total,
    nextCursor: r.nextCursor,
    sort: p.sort,
    ...(p.country ? { cities: await travelTipRepo.cityChips(db, p.country) } : {}),
  });
}

/**
 * Post a tip: `{ countryCode, city?, category, title, body, visitedMonth: "YYYY-MM", language,
 * declarations: ["ownExperience","noPersonalData"], acceptTerms? }`. 201 with the published tip,
 * or 422 `tip_refused` with `errors` (nothing is saved).
 */
export async function POST(req: Request) {
  return tipRoute(
    req,
    async ({ user, body }) => {
      const r = await submitTip(user, body, { acceptTerms: body.acceptTerms === true });
      return submitResponse(r, 201, async () => {
        if (!r.ok) return null;
        const t = await travelTipRepo.getTip(getPrisma(), r.id, { userId: user.id });
        const locale = apiLocale(req, user.locale);
        return t ? apiTipDetail(t, locale, await visaFor(passportOf(user, req), [t])) : null;
      });
    },
    { body: true },
  );
}
