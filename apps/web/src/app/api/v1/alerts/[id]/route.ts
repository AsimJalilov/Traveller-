import { NextResponse } from 'next/server';
import { AlertLimitError, alertRepo, billingRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { alertView, snapshotView } from '@/lib/api-views';
import { userMoney } from '@/lib/currency';

type Ctx = RouteContext<'/api/v1/alerts/[id]'>;

/** One alert with its price history (oldest first) — owner only. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const a = await alertRepo.getAlert(getPrisma(), user.id, (await ctx.params).id);
  if (!a) return apiError('not_found', 404);
  const m = await userMoney(user.currency);
  return apiJson({ ...alertView(a, m), history: a.snapshots.map((s) => snapshotView(s, m)) });
}

/** Pause or resume: `{ "active": false }`. */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (typeof body?.active !== 'boolean') return apiError('invalid_body', 400);
  const { id } = await ctx.params;
  const db = getPrisma();
  try {
    const plan = await billingRepo.entitlements(db, user.id);
    if (!(await alertRepo.setAlertActive(db, user.id, id, body.active, plan.maxActiveAlerts)))
      return apiError('not_found', 404);
  } catch (error) {
    if (error instanceof AlertLimitError) return apiError('limit', 409);
    throw error;
  }
  const a = await alertRepo.getAlert(db, user.id, id, 0);
  return a ? apiJson(alertView(a, await userMoney(user.currency))) : apiError('not_found', 404);
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const ok = await alertRepo.deleteAlert(getPrisma(), user.id, (await ctx.params).id);
  return ok ? new NextResponse(null, { status: 204 }) : apiError('not_found', 404);
}
