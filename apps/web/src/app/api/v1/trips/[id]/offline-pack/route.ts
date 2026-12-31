import { NextResponse } from 'next/server';
import { OfflinePackError, REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { loadTripPack } from '@/lib/trip-pack';

type Ctx = RouteContext<'/api/v1/trips/[id]/offline-pack'>;

/**
 * The trip's offline pack for the phone (read-only copy, built now; nothing is stored).
 * 401 without a token, 404 for another user's or a missing trip, 409 `trip_ended`,
 * 413 `pack_too_large` (over 64 KB), 429 after 30 requests in 10 minutes. Free for everyone.
 * `?version=2` adds the trip's published airport cards (dropped first when over 64 KB,
 * `airportsOmitted: true`); `?version=3` also adds the Gün-gün plan (notes, then items trimmed
 * over 64 KB, flagged); without `version` the pack is v1, as installed apps expect.
 */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.offlinePack, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const locale = apiLocale(req, user.locale);
  try {
    const asked = new URL(req.url).searchParams.get('version');
    const version = asked === '3' ? 3 : asked === '2' ? 2 : 1;
    const pack = await loadTripPack(user, (await ctx.params).id, locale, new Date(), version);
    if (!pack) return apiError('not_found', 404);
    return apiJson(pack);
  } catch (e) {
    if (e instanceof OfflinePackError) return apiError(e.code, e.code === 'trip_ended' ? 409 : 413);
    throw e;
  }
}
