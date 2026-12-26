import { expenseRepo, getPrisma } from '@travelapp/db';
import { expenseRoute, fieldErrors, ledgerResponse } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/participants'>;

/** Owner: `{ name }` adds a plain-name participant (a friend not in the app). */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    const r = await expenseRepo.addNameParticipant(getPrisma(), id, user.id, body.name);
    if (!r.ok) return fieldErrors(locale, r.errors);
    return ledgerResponse(id, user, locale, 201);
  });
}
