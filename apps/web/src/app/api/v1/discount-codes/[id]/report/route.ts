import { REQUEST_LIMITS, validateDiscountReport } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { dcRoute, limited } from '@/lib/discount-codes-api';

/** `{ reason, details? }`; the third open report hides the code until an admin looks. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]/report'>) {
  return dcRoute(
    req,
    async ({ user, body }) => {
      const { id } = await ctx.params;
      const parsed = validateDiscountReport(body);
      if (!parsed.ok) {
        const first = Object.values(parsed.errors)[0] ?? 'invalid';
        return apiJson(
          { error: first, errors: parsed.errors, matches: parsed.matches },
          { status: 400 },
        );
      }
      const over = await limited(REQUEST_LIMITS.discountCodeReport, `user:${user.id}`);
      if (over) return over;
      const r = await discountCodeRepo.reportCode(getPrisma(), id, user.id, parsed.data);
      return apiJson({ ok: true, hidden: r.hidden }, { status: 201 });
    },
    { body: true },
  );
}
