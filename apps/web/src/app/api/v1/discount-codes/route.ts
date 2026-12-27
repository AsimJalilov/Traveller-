import { REQUEST_LIMITS, validateDiscountCodeInput } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiError, apiJson, apiOptionalUser, apiThrottle } from '@/lib/api';
import { discountCodesEnabled, parseListParams } from '@/lib/discount-codes';
import { codeView, dcRoute, limited } from '@/lib/discount-codes-api';

/**
 * Listed codes (works signed out; never a `code` field for codes the viewer has not revealed).
 * `?category&brand&q&sort&cursor`; with a category also `brands` (top 8) for the chips.
 */
export async function GET(req: Request) {
  if (!discountCodesEnabled()) return apiError('not_found', 404);
  const throttled = await apiThrottle();
  if (throttled) return throttled;
  const user = await apiOptionalUser(req);
  const sp = new URL(req.url).searchParams;
  const p = parseListParams(Object.fromEntries(sp));
  const r = await discountCodeRepo.listCodes(
    getPrisma(),
    { ...p, cursor: sp.get('cursor') },
    { userId: user?.id ?? null },
  );
  return apiJson({
    items: r.items.map(codeView),
    total: r.total,
    nextCursor: r.nextCursor,
    ...(p.category ? { brands: r.brands } : {}),
  });
}

/** Post a code: `{ category, brand, code, validUntil, percent, conditions, kind, declarations, acceptTerms }`. */
export async function POST(req: Request) {
  return dcRoute(
    req,
    async ({ user, body }) => {
      const parsed = validateDiscountCodeInput(body);
      if (!parsed.ok) {
        const first = Object.values(parsed.errors)[0] ?? 'invalid';
        return apiJson(
          { error: first, errors: parsed.errors, matches: parsed.matches },
          { status: 400 },
        );
      }
      const db = getPrisma();
      const status = await discountCodeRepo.posterStatus(db, user.id);
      if (status.suspended) return apiError('suspended', 403);
      if (!status.phoneVerified) return apiError('phone_required', 403);
      if (!status.termsAccepted && body.acceptTerms !== true)
        return apiError('terms_required', 403);
      const over = await limited(REQUEST_LIMITS.discountCodeCreate, `user:${user.id}`);
      if (over) return apiJson({ error: 'rate_limited', limit: 'daily' }, { status: 429 });
      const r = await discountCodeRepo.createCode(db, user.id, parsed.data, {
        acceptTerms: body.acceptTerms === true,
      });
      return apiJson(r, { status: 201 });
    },
    { body: true },
  );
}
