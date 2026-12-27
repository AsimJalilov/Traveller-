import { REQUEST_LIMITS } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { dcRoute, limited } from '@/lib/discount-codes-api';

/** Single-use codes: one atomic claim; the loser of a race gets 409 `already_claimed`. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]/claim'>) {
  return dcRoute(req, async ({ user }) => {
    const { id } = await ctx.params;
    const over = await limited(REQUEST_LIMITS.discountCodeClaim, `user:${user.id}`);
    if (over) return over;
    const r = await discountCodeRepo.claimCode(getPrisma(), id, user.id);
    return apiJson({ code: r.code });
  });
}
