import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/settlements/[settlementId]/decline'>;

/** Receiver (or the owner for a plain-name receiver): "Almamışam" on a pending settle-up. */
export async function POST(req: Request, ctx: Ctx) {
  const { id, settlementId } = await ctx.params;
  return expenseRoute(
    req,
    async ({ user, locale }) => {
      await expenseRepo.decideSettlement(getPrisma(), id, settlementId, user.id, 'decline');
      return ledgerResponse(id, user, locale);
    },
    { needsBody: false },
  );
}
