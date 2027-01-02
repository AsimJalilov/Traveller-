import { apiError, apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { findAirports } from '@/lib/airport-search';

/**
 * Airport search by city, airport name, code or country (public; GET ?q=&locale=).
 * Groups by city so a city with several airports offers a choice. Nothing is stored.
 */
export async function GET(req: Request) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60);
  if (q.trim().length < 2) return apiError('query_too_short', 400);
  return apiJson({ groups: findAirports(q, apiLocale(req)) });
}
