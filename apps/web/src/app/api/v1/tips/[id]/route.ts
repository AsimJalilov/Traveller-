import { getPrisma, travelTipRepo } from '@travelapp/db';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { isStaff } from '@/lib/auth/session';
import { searchTerms } from '@travelapp/core';
import { submitTip, travelTipsEnabled, visaFor } from '@/lib/travel-tips';
import { apiTipDetail, submitResponse, tipRoute } from '@/lib/travel-tips-api';

/** One tip; hidden tips 404 except for the author (with the status reason) and admins. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/tips/[id]'>) {
  if (!travelTipsEnabled()) return apiError('not_found', 404);
  const throttled = await apiThrottle();
  if (throttled) return throttled;
  const { id } = await ctx.params;
  const user = await apiOptionalUser(req);
  const t = await travelTipRepo.getTip(getPrisma(), id, {
    userId: user?.id ?? null,
    isAdmin: isStaff(user),
  });
  if (!t) return apiError('not_found', 404);
  const terms = searchTerms(new URL(req.url).searchParams.get('q'));
  return apiJson({
    tip: apiTipDetail(
      t,
      apiLocale(req, user?.locale),
      await visaFor(passportOf(user, req), [t]),
      terms,
    ),
  });
}

/** Author edit (`city, category, title, body, visitedMonth`): the same checks as a new tip. */
export async function PATCH(req: Request, ctx: RouteContext<'/api/v1/tips/[id]'>) {
  return tipRoute(
    req,
    async ({ user, body }) => {
      const { id } = await ctx.params;
      const r = await submitTip(user, body, { editId: id });
      return submitResponse(r, 200, async () => {
        const t = await travelTipRepo.getTip(getPrisma(), id, { userId: user.id });
        const locale = apiLocale(req, user.locale);
        return t ? apiTipDetail(t, locale, await visaFor(passportOf(user, req), [t])) : null;
      });
    },
    { body: true },
  );
}

/** Author delete (with votes and reports). */
export async function DELETE(req: Request, ctx: RouteContext<'/api/v1/tips/[id]'>) {
  return tipRoute(req, async ({ user }) => {
    const { id } = await ctx.params;
    await travelTipRepo.deleteTip(getPrisma(), id, user.id);
    return apiJson({ ok: true });
  });
}
