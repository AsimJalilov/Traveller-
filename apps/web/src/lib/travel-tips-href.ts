/** Client-safe list URL builder for the tips pages. */
export interface TipHrefParams {
  country?: string | null;
  city?: string | null;
  category?: string | null;
  lang?: string | null;
  q?: string | null;
  sortParam?: string | null;
}

/** `/az/tips?…` or `/az/country/france/tips?…` (empty params dropped). */
export function tipsHref(base: string, p: TipHrefParams, withCountry = false): string {
  const s = new URLSearchParams();
  if (withCountry && p.country) s.set('country', p.country);
  if (p.q) s.set('q', p.q);
  if (p.category) s.set('category', p.category);
  if (p.city) s.set('city', p.city);
  if (p.lang) s.set('lang', p.lang);
  if (p.sortParam) s.set('sort', p.sortParam);
  const str = s.toString();
  return `${base}${str ? `?${str}` : ''}`;
}

/** Analytics bucket for a result count (no exact numbers sent). */
export const resultBucket = (n: number) => (n === 0 ? '0' : n <= 5 ? '1-5' : '6+');
