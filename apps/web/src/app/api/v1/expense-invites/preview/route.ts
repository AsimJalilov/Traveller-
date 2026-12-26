import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson } from '@/lib/api';
import { expenseRoute } from '@/lib/expenses-api';
import { previewFor } from '@/lib/expenses';
import { clientIp, withinLimit } from '@/lib/rate-limit';

/**
 * `{ token } | { code }` → owner display name, trip title, dates, member count and the name
 * others will see. Every unusable invite is 410 `invite_invalid`; 10 per 10 min (user and IP).
 */
export async function POST(req: Request) {
  return expenseRoute(
    req,
    async ({ user, locale, body }) => {
      if (!(await withinLimit(REQUEST_LIMITS.expenseJoin, `ip:${await clientIp()}`)))
        return apiError('rate_limited', 429);
      const p = await previewFor(locale, user.id, {
        token: typeof body.token === 'string' ? body.token : undefined,
        code: typeof body.code === 'string' ? body.code : undefined,
      });
      if (!p.ok)
        return apiJson(
          { error: p.code, message: p.message },
          { status: p.code === 'invite_invalid' ? 410 : 400 },
        );
      return apiJson({
        preview: {
          alreadyMember: p.alreadyMember,
          ledgerPath: p.ledgerPath,
          ownerName: p.ownerName,
          title: p.title,
          dates: p.dates,
          memberCount: p.memberCount,
          linkName: p.linkName,
          myName: p.myName,
        },
      });
    },
    { limit: 'expenseJoin' },
  );
}
