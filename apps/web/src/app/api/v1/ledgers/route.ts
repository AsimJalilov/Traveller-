import { expenseRepo, getPrisma } from '@travelapp/db';
import { apiError, apiJson } from '@/lib/api';
import { expenseRoute, ledgerJson, ledgerResponse } from '@/lib/expenses-api';
import { sharedLedgerList } from '@/lib/expenses';

/**
 * `?tripId=` | `?planId=`: the ledger of that trip / plan (`ledger` null with `canStart` for
 * the owner or `canJoin` for an accepted plan member; 404 for anyone else).
 * `?shared=1`: ledgers of other people's trips and plans the user joined.
 */
export async function GET(req: Request) {
  return expenseRoute(req, async ({ user, locale }) => {
    const q = new URL(req.url).searchParams;
    if (q.get('shared')) return apiJson({ ledgers: await sharedLedgerList(user.id, locale) });
    const tripId = q.get('tripId');
    const planId = q.get('planId');
    if (!tripId && !planId) return apiError('invalid', 400);
    const db = getPrisma();
    const ref = tripId ? { tripId } : { planId: planId ?? '' };
    const id = await expenseRepo.ledgerIdFor(db, ref);
    if (id) {
      const json = await ledgerJson(id, user, locale);
      if (json) return apiJson({ ledger: json, canStart: false, canJoin: false });
      if (planId) {
        const req2 = await db.joinRequest.findUnique({
          where: { planId_requesterId: { planId, requesterId: user.id } },
          select: { status: true },
        });
        if (req2?.status === 'accepted')
          return apiJson({ ledger: null, ledgerId: id, canStart: false, canJoin: true });
      }
      return apiError('not_found', 404);
    }
    const owner = tripId
      ? await db.trip.findFirst({ where: { id: tripId, userId: user.id }, select: { id: true } })
      : await db.tripPlan.findFirst({
          where: { id: planId ?? '', ownerId: user.id },
          select: { id: true },
        });
    if (!owner) return apiError('not_found', 404);
    return apiJson({ ledger: null, canStart: true, canJoin: false });
  });
}

/** `{ tripId | planId, currency, displayName }`: start the split (trip / plan owner only; 400 `name_required` without a name). */
export async function POST(req: Request) {
  return expenseRoute(req, async ({ user, locale, body }) => {
    const ref =
      typeof body.tripId === 'string'
        ? { tripId: body.tripId }
        : typeof body.planId === 'string'
          ? { planId: body.planId }
          : null;
    if (!ref) return apiError('invalid', 400);
    const id = await expenseRepo.createLedger(
      getPrisma(),
      user.id,
      ref,
      String(body.currency ?? ''),
      body.displayName,
    );
    if (!id) return apiError('not_found', 404);
    return ledgerResponse(id, user, locale, 201);
  });
}
