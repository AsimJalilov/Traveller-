import { REQUEST_LIMITS } from '@travelapp/core';
import { expenseRepo, getPrisma } from '@travelapp/db';
import { getMessages } from '@travelapp/i18n';
import { apiError, apiJson } from '@/lib/api';
import { expenseApiError, expenseRoute, ledgerResponse } from '@/lib/expenses-api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { ExpenseError } from '@travelapp/db';

/** `{ token } | { code }, displayName?` → joins (or opens it for a member) and returns the ledger. */
export async function POST(req: Request) {
  return expenseRoute(
    req,
    async ({ user, locale, body }) => {
      if (!(await withinLimit(REQUEST_LIMITS.expenseJoin, `ip:${await clientIp()}`)))
        return apiError('rate_limited', 429);
      try {
        const r = await expenseRepo.acceptInvite(getPrisma(), user.id, {
          token: typeof body.token === 'string' ? body.token : undefined,
          code: typeof body.code === 'string' ? body.code : undefined,
          displayName: body.displayName,
        });
        return ledgerResponse(r.ledgerId, user, locale, r.joined ? 201 : 200);
      } catch (e) {
        // The joiner is not the owner: "the list is full", no Premium offer.
        if (e instanceof ExpenseError && e.code === 'participant_limit')
          return apiJson(
            { error: 'participant_limit', message: getMessages(locale).expenses.inviteFull },
            { status: 403 },
          );
        if (e instanceof ExpenseError && e.code === 'invite_invalid')
          return apiJson(
            { error: 'invite_invalid', message: getMessages(locale).expenses.inviteInvalid },
            { status: 410 },
          );
        return expenseApiError(e, locale);
      }
    },
    { limit: 'expenseJoin' },
  );
}
