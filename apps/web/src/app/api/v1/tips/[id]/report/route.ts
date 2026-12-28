import { REQUEST_LIMITS, validateTipReport } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { apiError, apiJson } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { tipRoute } from '@/lib/travel-tips-api';

/** `{ reason, details? }`; the third member's open report hides the tip until an admin looks. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/tips/[id]/report'>) {
  return tipRoute(
    req,
    async ({ user, body }) => {
      const { id } = await ctx.params;
      const parsed = validateTipReport(body);
      if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
      if (!(await withinLimit(REQUEST_LIMITS.travelTipReport, `user:${user.id}`)))
        return apiError('rate_limited', 429);
      const r = await travelTipRepo.reportTip(getPrisma(), id, user.id, parsed.value);
      return apiJson({ ok: true, hidden: r.hidden }, { status: 201 });
    },
    { body: true },
  );
}
