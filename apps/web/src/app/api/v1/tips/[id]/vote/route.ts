import { REQUEST_LIMITS } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { apiError, apiJson } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { tipRoute } from '@/lib/travel-tips-api';

async function vote(req: Request, ctx: RouteContext<'/api/v1/tips/[id]/vote'>, on: boolean) {
  return tipRoute(req, async ({ user }) => {
    const { id } = await ctx.params;
    if (!(await withinLimit(REQUEST_LIMITS.travelTipVote, `user:${user.id}`)))
      return apiError('rate_limited', 429);
    return apiJson(await travelTipRepo.setVote(getPrisma(), id, user.id, on));
  });
}

/** "Faydalı" on. */
export const PUT = (req: Request, ctx: RouteContext<'/api/v1/tips/[id]/vote'>) =>
  vote(req, ctx, true);
/** "Faydalı" taken back. */
export const DELETE = (req: Request, ctx: RouteContext<'/api/v1/tips/[id]/vote'>) =>
  vote(req, ctx, false);
