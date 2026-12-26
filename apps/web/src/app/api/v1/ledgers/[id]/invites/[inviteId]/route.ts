import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { expenseRoute } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/invites/[inviteId]'>;

/** Owner: revoke an invite. */
export async function DELETE(req: Request, ctx: Ctx) {
  const { id, inviteId } = await ctx.params;
  return expenseRoute(req, async ({ user }) => {
    await expenseRepo.revokeInvite(getPrisma(), id, inviteId, user.id);
    return apiJson({ ok: true });
  });
}
