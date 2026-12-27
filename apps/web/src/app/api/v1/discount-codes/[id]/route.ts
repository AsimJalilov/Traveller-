import { REQUEST_LIMITS } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiError, apiJson, apiOptionalUser, apiThrottle } from '@/lib/api';
import { isStaff } from '@/lib/auth/session';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { codeView, dcRoute, limited } from '@/lib/discount-codes-api';

/** One code: `code` only for the poster, a revealer or the claimant; unlisted codes 404 for others. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]'>) {
  if (!discountCodesEnabled()) return apiError('not_found', 404);
  const throttled = await apiThrottle();
  if (throttled) return throttled;
  const { id } = await ctx.params;
  const user = await apiOptionalUser(req);
  const code = await discountCodeRepo.getCode(getPrisma(), id, {
    userId: user?.id ?? null,
    isAdmin: isStaff(user),
  });
  if (!code) return apiError('not_found', 404);
  return apiJson({ code: codeView(code) });
}

/** Poster edit: `{ brand?, validUntil, percent?, conditions? }`; after the first reveal only an earlier expiry. */
export async function PATCH(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]'>) {
  return dcRoute(
    req,
    async ({ user, body }) => {
      const { id } = await ctx.params;
      const over = await limited(REQUEST_LIMITS.discountCodeEdit, `user:${user.id}`);
      if (over) return over;
      await discountCodeRepo.editCode(getPrisma(), id, user.id, body);
      const code = await discountCodeRepo.getCode(getPrisma(), id, { userId: user.id });
      return code ? apiJson({ code: codeView(code) }) : apiError('not_found', 404);
    },
    { body: true },
  );
}
