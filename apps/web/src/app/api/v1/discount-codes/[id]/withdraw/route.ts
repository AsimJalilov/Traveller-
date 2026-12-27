import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { dcRoute } from '@/lib/discount-codes-api';

export async function POST(
  req: Request,
  ctx: RouteContext<'/api/v1/discount-codes/[id]/withdraw'>,
) {
  return dcRoute(req, async ({ user }) => {
    const { id } = await ctx.params;
    await discountCodeRepo.withdrawCode(getPrisma(), id, user.id);
    return apiJson({ ok: true });
  });
}
