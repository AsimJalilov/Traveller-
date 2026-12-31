import { NextResponse } from 'next/server';
import { DELAY_THRESHOLDS, REQUEST_LIMITS } from '@travelapp/core';
import { flightRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { flightAlertsOn, flightCardView } from '@/lib/flight-alerts';
import { withinLimit } from '@/lib/rate-limit';

type Ctx = RouteContext<'/api/v1/flights/[id]'>;

/** `{ delayThreshold: 15 | 30 | 60 }` → the updated flight. */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!flightAlertsOn()) return apiError('disabled', 404);
  if (!(await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  const n = Number(body?.delayThreshold);
  if (!(DELAY_THRESHOLDS as readonly number[]).includes(n))
    return apiError('threshold_invalid', 400);
  const { id } = await ctx.params;
  const db = getPrisma();
  if (!(await flightRepo.setDelayThreshold(db, user.id, id, n))) return apiError('not_found', 404);
  const f = await flightRepo.getFlight(db, user.id, id);
  return f
    ? apiJson({ flight: flightCardView(f, apiLocale(req, user.locale)) })
    : apiError('not_found', 404);
}

/** Stops tracking (the row and its notice log are deleted). */
export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const ok = await flightRepo.removeFlight(getPrisma(), user.id, (await ctx.params).id);
  return ok ? new NextResponse(null, { status: 204 }) : apiError('not_found', 404);
}
