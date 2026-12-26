import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/settlements/[settlementId]'>;

/** Undo a confirmed / declined settle-up (receiver or owner). */
export async function DELETE(req: Request, ctx: Ctx) {
  const { id, settlementId } = await ctx.params;
  return expenseRoute(req, async ({ user, locale }) => {
    await expenseRepo.undoSettlement(getPrisma(), id, settlementId, user.id);
    return ledgerResponse(id, user, locale);
  });
}
