import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, fieldErrors, ledgerResponse } from '@/lib/expenses-api';
import { convertExpense } from '@/lib/expenses';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/expenses'>;

/**
 * `{ payerId, amount, currency, category, spentOn, description?, splitMode: equal|exact,
 * participantIds? | shares? }` → 201 with the ledger. Converted once at the stored rate
 * (503 `rate_error` when no rate is known).
 */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    const r = await expenseRepo.addExpense(getPrisma(), id, user.id, body, {
      convert: convertExpense,
    });
    if (!r.ok) return fieldErrors(locale, r.errors);
    return ledgerResponse(id, user, locale, 201);
  });
}
