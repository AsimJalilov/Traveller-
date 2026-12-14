import { altConditions } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiThrottle } from '@/lib/api';
import { filterDestinations, getDestinations, parseVisaFilter } from '@/lib/visa';

/** Visa rules for a passport, with names in the requested language. Public data. */
export async function GET(req: Request) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const q = new URL(req.url).searchParams;
  const passport = (q.get('passport') ?? 'AZ').toUpperCase();
  if (!/^[A-Z]{2}$/.test(passport)) return apiError('invalid_passport', 400);
  const locale = apiLocale(req);
  const all = await getDestinations(passport, locale);
  if (!all) return apiError('unavailable', 503);
  const list = filterDestinations(all, parseVisaFilter(q.get('filter')));
  return apiJson({
    passport,
    locale,
    items: list.map((d) => ({
      code: d.code,
      slug: d.slug,
      name: d.name,
      flag: d.flag,
      type: d.type,
      maxStayDays: d.maxStayDays,
      freshness: d.freshness,
      sourceUrl: d.sourceUrl,
      evisaUrl: d.evisaUrl,
      altEntry: d.altEntry
        ? {
            visas: d.altEntry.visas,
            maxStayDays: d.altEntry.maxStayDays,
            conditions: altConditions(d.altEntry, locale),
          }
        : null,
    })),
  });
}
