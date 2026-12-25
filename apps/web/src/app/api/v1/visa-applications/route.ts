import { NextResponse } from 'next/server';
import { MAX_ACTIVE_VISA_APPLICATIONS, REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { listApplicationViews, startApplication } from '@/lib/visa-applications';
import { slugsFor } from '@/lib/visa-guide';

/** "Müraciətlərim": the user's tracked visa applications (active first) and the 10 limit. */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const views = await listApplicationViews(user.id);
  const slugs = await slugsFor([...new Set(views.map((a) => a.destinationCode))]);
  const items = views.map((a) => ({ ...a, slug: slugs.get(a.destinationCode) ?? null }));
  return apiJson({
    items,
    active: items.filter((a) => a.decision === 'pending').length,
    maxActive: MAX_ACTIVE_VISA_APPLICATIONS,
  });
}

/**
 * `{ destinationCode, visaKind?: "tourist", tripId? }`. The same destination + kind while
 * active returns the existing one (200). 403 `application_limit` with 10 active ones (every plan).
 */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.trips, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const r = await startApplication(user.id, passport, body);
  if (!r.ok) {
    if (r.error === 'limit')
      return apiJson(
        { error: 'application_limit', limit: MAX_ACTIVE_VISA_APPLICATIONS },
        { status: 403 },
      );
    return apiError(
      r.error === 'country' ? 'not_found' : 'invalid',
      r.error === 'country' ? 404 : 400,
    );
  }
  return apiJson({ ...r.application, existing: !!r.existing }, { status: r.existing ? 200 : 201 });
}
