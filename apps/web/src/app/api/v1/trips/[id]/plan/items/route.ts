import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiLocale, apiUser } from '@/lib/api';
import { addPlanItem } from '@/lib/day-plan';
import { planResponse } from '@/lib/day-plan-api';
import { withinLimit } from '@/lib/rate-limit';

type Ctx = RouteContext<'/api/v1/trips/[id]/plan/items'>;

/**
 * `{ title, startTime?, endTime?, category?, place?, note?, day? (1…N | null) }` → 201 `{ item }`;
 * 400 `invalid` + `errors`, 403 `read_only`, 404, 409 `day_full` / `trip_full` + `limit`, 429.
 */
export async function POST(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const r = await addPlanItem(user.id, (await ctx.params).id, body, apiLocale(req, user.locale));
  return planResponse(r, 201);
}
