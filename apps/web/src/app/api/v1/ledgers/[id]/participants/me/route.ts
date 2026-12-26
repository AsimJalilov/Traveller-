import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiError } from '@/lib/api';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/participants/me'>;

/** `{ notify: boolean }`: notifications for this ledger. */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    if (typeof body.notify !== 'boolean') return apiError('invalid', 400);
    await expenseRepo.setNotify(getPrisma(), id, user.id, body.notify);
    return ledgerResponse(id, user, locale);
  });
}
