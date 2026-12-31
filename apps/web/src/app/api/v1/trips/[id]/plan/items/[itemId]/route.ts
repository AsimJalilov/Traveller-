import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiLocale, apiUser } from '@/lib/api';
import { deletePlanItem, updatePlanItem } from '@/lib/day-plan';
import { planResponse } from '@/lib/day-plan-api';
import { withinLimit } from '@/lib/rate-limit';

type Ctx = RouteContext<'/api/v1/trips/[id]/plan/items/[itemId]'>;

/** All fields as in POST (a new `day` appends the item there) → `{ item }`. */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const { id, itemId } = await ctx.params;
  return planResponse(await updatePlanItem(user.id, id, itemId, body, apiLocale(req, user.locale)));
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const { id, itemId } = await ctx.params;
  const r = await deletePlanItem(user.id, id, itemId);
  return r.ok ? new NextResponse(null, { status: 204 }) : planResponse(r);
}
