import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/participants/[participantId]'>;

/** Owner: removes a participant (kept as "(çıxıb)" when they have history). */
export async function DELETE(req: Request, ctx: Ctx) {
  const { id, participantId } = await ctx.params;
  return expenseRoute(req, async ({ user, locale }) => {
    await expenseRepo.removeParticipant(getPrisma(), id, participantId, user.id);
    return ledgerResponse(id, user, locale);
  });
}
