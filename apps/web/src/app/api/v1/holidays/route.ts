import { upcomingHolidays } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { holidaysEnabled, holidaysToday, publishedHolidays } from '@/lib/holidays';
import { periodJson } from './shared';

/**
 * Published holiday periods (public). `?year=2027` lists that year (past ones included);
 * without it the upcoming ones (not over yet, next 12 months). Drafts are never listed.
 */
export async function GET(req: Request) {
  const limited = await apiThrottle();
  if (limited) return limited;
  if (!holidaysEnabled()) return apiError('not_found', 404);
  const locale = apiLocale(req);
  const today = holidaysToday();
  const yearRaw = new URL(req.url).searchParams.get('year');
  if (yearRaw !== null && !/^\d{4}$/.test(yearRaw)) return apiError('year_invalid', 400);
  const all = await publishedHolidays();
  const list = yearRaw
    ? all.filter((p) => p.year === Number(yearRaw) || p.restStart.startsWith(yearRaw))
    : upcomingHolidays(all, today);
  return apiJson({ today, periods: list.map((p) => periodJson(p, locale, today)) });
}
