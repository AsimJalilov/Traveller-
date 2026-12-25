import { NextResponse } from 'next/server';
import { MAX_ACTIVE_VISA_APPLICATIONS, REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { changeApplication, removeApplication } from '@/lib/visa-applications';

type Ctx = RouteContext<'/api/v1/visa-applications/[id]'>;

/**
 * Steps: `{ documentsReady?, appointmentBooked?, appointmentDate?: "YYYY-MM-DD" | null,
 * applied?, decision?: pending|approved|refused|withdrawn, remindAppointment? }`. Any other
 * field (reference numbers, times, places) is refused with 400.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.trips, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const r = await changeApplication(user.id, (await ctx.params).id, body);
  if (r.ok) return apiJson(r.application);
  if (r.error === 'not_found') return apiError('not_found', 404);
  if (r.error === 'limit')
    return apiJson(
      { error: 'application_limit', limit: MAX_ACTIVE_VISA_APPLICATIONS },
      { status: 403 },
    );
  return apiError('invalid', 400);
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  return (await removeApplication(user.id, (await ctx.params).id))
    ? new NextResponse(null, { status: 204 })
    : apiError('not_found', 404);
}
