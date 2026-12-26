import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { expenseRoute } from '@/lib/expenses-api';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/leave'>;

/** A member leaves (balance must be 0: 409 `balance_not_zero`). */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(
    req,
    async ({ user }) => {
      await expenseRepo.leaveLedger(getPrisma(), id, user.id);
      return apiJson({ ok: true });
    },
    { needsBody: false },
  );
}
