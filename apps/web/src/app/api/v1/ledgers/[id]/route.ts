import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiError } from '@/lib/api';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]'>;

/** Expenses, participants, balances, transfers, pending settlements, `me`, `role` (404 for non-members). */
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, ({ user, locale }) => ledgerResponse(id, user, locale));
}

/** `{ currency }` (owner, before the first expense) and/or `{ notify }` (own participant). */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    const db = getPrisma();
    if (!('currency' in body) && !('notify' in body)) return apiError('invalid', 400);
    if ('currency' in body)
      await expenseRepo.setLedgerCurrency(db, id, user.id, String(body.currency ?? ''));
    if ('notify' in body) {
      if (typeof body.notify !== 'boolean') return apiError('invalid', 400);
      await expenseRepo.setNotify(db, id, user.id, body.notify);
    }
    return ledgerResponse(id, user, locale);
  });
}
