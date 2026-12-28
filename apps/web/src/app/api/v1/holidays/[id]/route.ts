import { apiError, apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { holidaysToday, publishedHoliday } from '@/lib/holidays';
import { periodJson } from '../shared';

/** One published period (public); drafts and unknown ids → 404. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/holidays/[id]'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const { id } = await ctx.params;
  const p = /^[A-Za-z0-9_-]{1,64}$/.test(id) ? await publishedHoliday(id) : null;
  if (!p) return apiError('not_found', 404);
  return apiJson({ period: periodJson(p, apiLocale(req), holidaysToday()) });
}
