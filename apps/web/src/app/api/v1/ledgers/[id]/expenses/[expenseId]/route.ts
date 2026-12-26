import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, fieldErrors, ledgerResponse } from '@/lib/expenses-api';
import { convertExpense } from '@/lib/expenses';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/expenses/[expenseId]'>;

/** Edit (payer or owner): the same fields as `POST`; the stored rate stays unless amount, currency or date change. */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id, expenseId } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    const r = await expenseRepo.updateExpense(getPrisma(), id, expenseId, user.id, body, {
      convert: convertExpense,
    });
    if (!r.ok) return fieldErrors(locale, r.errors);
    return ledgerResponse(id, user, locale);
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { id, expenseId } = await ctx.params;
  return expenseRoute(req, async ({ user, locale }) => {
    await expenseRepo.deleteExpense(getPrisma(), id, expenseId, user.id);
    return ledgerResponse(id, user, locale);
  });
}
