import { expenseRepo, getPrisma } from '@travelapp/db';
import { formatInviteCode } from '@travelapp/core';
import { apiError, apiJson } from '@/lib/api';
import { expenseRoute, fieldErrors } from '@/lib/expenses-api';
import { inviteList } from '@/lib/expenses';
import { inviteBaseUrl } from '@/lib/invite-url';

type Ctx = RouteContext<'/api/v1/ledgers/[id]/invites'>;

/** Owner: active invites (never the token or code again). */
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale }) => {
    const l = await expenseRepo.getLedger(getPrisma(), id, user.id);
    if (!l) return apiError('not_found', 404);
    if (l.access !== 'owner') return apiError('not_allowed', 403);
    return apiJson({ invites: await inviteList(l, user.id, locale) });
  });
}

/** Owner: `{ ttlDays: 1|7|14, maxUses, participantId? }` → link + code, shown once. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return expenseRoute(req, async ({ user, locale, body }) => {
    const r = await expenseRepo.createInvite(getPrisma(), id, user.id, body);
    if (!r.ok) return fieldErrors(locale, r.errors);
    return apiJson(
      {
        invite: {
          id: r.invite.id,
          url: `${await inviteBaseUrl()}/${locale}/expenses/join/${r.invite.token}`,
          token: r.invite.token,
          code: formatInviteCode(r.invite.code),
          maxUses: r.invite.maxUses,
          expiresAt: r.invite.expiresAt.toISOString(),
        },
      },
      { status: 201 },
    );
  });
}
