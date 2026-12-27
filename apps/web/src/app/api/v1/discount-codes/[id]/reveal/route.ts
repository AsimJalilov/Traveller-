import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { dcRoute, revealLimited } from '@/lib/discount-codes-api';

/** Public codes: logs the reveal and returns the code (429 without it over the limit). */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/discount-codes/[id]/reveal'>) {
  return dcRoute(req, async ({ user }) => {
    const { id } = await ctx.params;
    const over = await revealLimited(user.id);
    if (over) return over;
    const r = await discountCodeRepo.revealCode(getPrisma(), id, user.id);
    return apiJson({ code: r.code });
  });
}
