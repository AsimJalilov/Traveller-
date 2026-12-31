import { REQUEST_LIMITS } from '@travelapp/core';
import { apiBody, apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { parseCheckerInput, runChecker, transitEnabled } from '@/lib/transit';
import { transitView } from '@/lib/transit-view';

/**
 * Tranzit viza yoxlaması (public, guests too): passport + airports + layover buckets + the
 * visas the traveller says they hold. Nothing is stored or logged; only an anonymous counter
 * of unknown results. 404 when `TRANSIT_CHECK_ENABLED=false`; 400 `{ error: 'invalid', errors: { field: code } }`;
 * 429 at 30 per 10 min per IP (60 per signed-in user).
 */
export async function POST(req: Request) {
  if (!transitEnabled()) return apiError('not_found', 404);
  const limited = await apiThrottle();
  if (limited) return limited;
  const user = await apiOptionalUser(req);
  const ok = user
    ? await withinLimit(REQUEST_LIMITS.transitCheckUser, user.id)
    : await withinLimit(REQUEST_LIMITS.transitCheck, await clientIp());
  if (!ok) return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const parsed = parseCheckerInput(body);
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const locale = apiLocale(req, user?.locale);
  const { results, summary } = await runChecker(parsed.data);
  return apiJson({ passport: parsed.data.passport, ...transitView(locale, results, summary) });
}
