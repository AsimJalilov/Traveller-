import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiUser } from '@/lib/api';
import { movePlanItem } from '@/lib/day-plan';
import { planResponse } from '@/lib/day-plan-api';
import { withinLimit } from '@/lib/rate-limit';

type Ctx = RouteContext<'/api/v1/trips/[id]/plan/items/[itemId]/move'>;

/**
 * `{ direction: 'up' | 'down' }` (one step; a step that changes nothing is a no-op) or
 * `{ day: 1…N | null }` (to the end of that day / Plansız) → `{ ok: true }`; 409 `day_full`.
 */
export async function POST(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const { id, itemId } = await ctx.params;
  return planResponse(await movePlanItem(user.id, id, itemId, body));
}
