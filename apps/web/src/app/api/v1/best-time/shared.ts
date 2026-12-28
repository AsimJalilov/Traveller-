import 'server-only';
import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiLocale, apiUser } from '@/lib/api';
import type { AppUser } from '@/lib/auth/session';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { loadBestTime, rawBestTime, type BestTimeLoad } from '@/lib/best-time/service';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import type { Locale } from '@travelapp/i18n';

const noStore = { 'Cache-Control': 'no-store' };

/**
 * Shared gate of the /api/v1/best-time routes: 404 when switched off, 401 signed out,
 * 429 over the search limit, 400 for a bad query, 502 when every month failed.
 */
export async function bestTimeRequest(
  req: Request,
  get: (k: string) => string | null | undefined,
): Promise<
  NextResponse | { user: AppUser; locale: Locale; load: Extract<BestTimeLoad, { kind: 'ok' }> }
> {
  if (!bestTimeEnabled()) return apiError('not_found', 404);
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const locale = apiLocale(req, user.locale);
  const load = await loadBestTime(user, rawBestTime(get, user.homeAirport), locale);
  if (load.kind === 'invalid')
    return NextResponse.json(
      { error: 'invalid_query', field: load.field, code: load.code },
      { status: 400, headers: noStore },
    );
  if (load.kind === 'no_airport')
    return NextResponse.json(
      { error: 'invalid_query', field: 'to', code: 'no_airport', countryCode: load.countryCode },
      { status: 400, headers: noStore },
    );
  if (load.kind === 'provider_failed') return apiError('provider_failed', 502);
  return { user, locale, load };
}
