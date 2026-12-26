import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiError } from '@/lib/api';
import { expenseRoute, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/settlements'>;

/**
 * `{ fromId, toId, amountCents | amount }`: "Ödədim" (pending until the receiver confirms),
 * "Aldım" or owner "Ödənildi" (confirmed at once). No money is moved.
 */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    if (typeof body.fromId !== 'string' || typeof body.toId !== 'string')
      return apiError('invalid', 400);
    await expenseRepo.createSettlement(getPrisma(), id, user.id, {
      fromId: body.fromId,
      toId: body.toId,
      amountCents: typeof body.amountCents === 'number' ? body.amountCents : undefined,
      amount: body.amount,
    });
    return ledgerResponse(id, user, locale, 201);
  });
}
