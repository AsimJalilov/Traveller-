import { NextResponse } from 'next/server';
import { AlertLimitError, alertRepo, billingRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { alertView, snapshotView } from '@/lib/api-views';
import { alertAdvice } from '@/lib/buy-advice';
import { userMoney } from '@/lib/currency';
import { reachableChannels } from '@/lib/notify';

type Ctx = RouteContext<'/api/v1/alerts/[id]'>;

/** One alert with its price history (oldest first) and "when to buy" advice — owner only. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const a = await alertRepo.getAlert(getPrisma(), user.id, (await ctx.params).id);
  if (!a) return apiError('not_found', 404);
  const [m, result, reach] = await Promise.all([
    userMoney(user.currency),
    alertAdvice(a),
    reachableChannels(user.id),
  ]);
  return apiJson({
    ...alertView(a, m, null, { locale: apiLocale(req, user.locale), result }),
    hasChannel: a.channels.some((c) => reach[c]),
    history: a.snapshots.map((s) => snapshotView(s, m)),
  });
}

/**
 * Pause or resume (`{ "active": false }`) and/or the "tell me when it's a good time to buy"
 * switch (`{ "notifyBuyAdvice": true }`, any plan).
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  const hasActive = typeof body?.active === 'boolean';
  const hasAdvice = typeof body?.notifyBuyAdvice === 'boolean';
  if (!body || (!hasActive && !hasAdvice)) return apiError('invalid_body', 400);
  if (('active' in body && !hasActive) || ('notifyBuyAdvice' in body && !hasAdvice))
    return apiError('invalid_body', 400);
  const { id } = await ctx.params;
  const db = getPrisma();
  try {
    if (hasActive) {
      const plan = await billingRepo.entitlements(db, user.id);
      if (
        !(await alertRepo.setAlertActive(
          db,
          user.id,
          id,
          body.active === true,
          plan.maxActiveAlerts,
        ))
      )
        return apiError('not_found', 404);
    }
    if (
      hasAdvice &&
      !(await alertRepo.setNotifyBuyAdvice(db, user.id, id, body.notifyBuyAdvice === true))
    )
      return apiError('not_found', 404);
  } catch (error) {
    if (error instanceof AlertLimitError) return apiError('limit', 409);
    throw error;
  }
  const a = await alertRepo.getAlert(db, user.id, id);
  if (!a) return apiError('not_found', 404);
  // Same shape as GET: the app replaces its copy with this answer (hasChannel included).
  const [m, result, reach] = await Promise.all([
    userMoney(user.currency),
    alertAdvice(a),
    reachableChannels(user.id),
  ]);
  return apiJson({
    ...alertView(a, m, null, { locale: apiLocale(req, user.locale), result }),
    hasChannel: a.channels.some((c) => reach[c]),
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const ok = await alertRepo.deleteAlert(getPrisma(), user.id, (await ctx.params).id);
  return ok ? new NextResponse(null, { status: 204 }) : apiError('not_found', 404);
}
