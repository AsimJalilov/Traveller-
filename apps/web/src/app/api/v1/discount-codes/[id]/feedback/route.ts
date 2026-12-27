import { REQUEST_LIMITS } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiError, apiJson } from '@/lib/api';
import { dcRoute, limited } from '@/lib/discount-codes-api';

/** `{ result: 'worked' | 'failed' }`, only after a reveal / claim (403 `not_revealed` before). */
export async function PUT(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]/feedback'>) {
  return dcRoute(
    req,
    async ({ user, body }) => {
      const { id } = await ctx.params;
      const result = body.result;
      if (result !== 'worked' && result !== 'failed') return apiError('invalid', 400);
      const over = await limited(REQUEST_LIMITS.discountCodeFeedback, `user:${user.id}`);
      if (over) return over;
      await discountCodeRepo.setFeedback(getPrisma(), id, user.id, result);
      return apiJson({ ok: true });
    },
    { body: true },
  );
}
