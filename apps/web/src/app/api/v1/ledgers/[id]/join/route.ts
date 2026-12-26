import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiError } from '@/lib/api';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/join'>;

/** Buddy plan: an accepted member joins the plan's ledger (`{ displayName? }`). */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(
    req,
    async ({ user, locale, body }) => {
      const db = getPrisma();
      const l = await db.expenseLedger.findUnique({ where: { id }, select: { planId: true } });
      if (!l?.planId) return apiError('not_found', 404);
      const ledgerId = await expenseRepo.joinPlanLedger(db, l.planId, user.id, {
        displayName: typeof body.displayName === 'string' ? body.displayName : null,
      });
      return ledgerResponse(ledgerId, user, locale);
    },
    { needsBody: false },
  );
}
