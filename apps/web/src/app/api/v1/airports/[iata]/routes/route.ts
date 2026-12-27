import { IATA_CODE, REQUEST_LIMITS, type LiveRouteDirection } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle } from '@/lib/api';
import { airportLiveRoutes } from '@/lib/live-routes';
import { clientIp, withinLimit } from '@/lib/rate-limit';

/**
 * Live public transport options (≤ 3) and the drive time between a published airport and its
 * city centre, from the Google Maps Routes API (mock without a key outside production). Fetched
 * on demand, never stored in the database. `status: "unavailable"` → the block is hidden.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/airports/[iata]/routes'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const code = (await ctx.params).iata.toUpperCase();
  if (!IATA_CODE.test(code)) return apiError('not_found', 404);
  const user = await apiOptionalUser(req);
  const ip = await clientIp();
  if (
    !(await withinLimit(REQUEST_LIMITS.liveRoutes, `ip:${ip}`)) ||
    (user && !(await withinLimit(REQUEST_LIMITS.liveRoutes, `user:${user.id}`)))
  )
    return apiError('rate_limited', 429);
  const locale = apiLocale(req, user?.locale);
  const dir = new URL(req.url).searchParams.get('dir');
  const direction: LiveRouteDirection = dir === 'from_city' ? 'from_city' : 'to_city';
  try {
    const view = await airportLiveRoutes(code, { locale, direction });
    if (!view) return apiError('not_found', 404);
    return apiJson(view);
  } catch (e) {
    console.error('[live-routes] provider failed:', e instanceof Error ? e.message : e);
    return apiError('provider_error', 502);
  }
}
