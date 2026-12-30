import { cardModel } from '@travelapp/core';
import { DEFAULT_LOCALE, isLocale } from '@travelapp/i18n';
import { siteUrl } from '@/lib/seo';
import { cardName, renderCard } from '@/lib/travel-map/card';
import { mapView } from '@/lib/travel-map/data';
import { lookupPublicMap } from '@/lib/travel-map/public';

const HEADERS = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

/**
 * OG image of a public map (square, the owner's saved options, logo always on). Private,
 * unknown or replaced links: the same plain 404. `?locale=` for the text (default az).
 */
export async function GET(req: Request, ctx: RouteContext<'/map/[publicId]/card.png'>) {
  const found = await lookupPublicMap((await ctx.params).publicId);
  if (found.kind === 'rate_limited')
    return new Response('Too Many Requests', { status: 429, headers: HEADERS });
  if (found.kind !== 'ok') return new Response('Not Found', { status: 404, headers: HEADERS });
  const q = new URL(req.url).searchParams.get('locale');
  const locale = isLocale(q) ? q : DEFAULT_LOCALE;
  const res = renderCard({
    model: cardModel(await mapView(found.owner, locale), cardName(locale), locale),
    format: 'square',
    locale,
    host: new URL(siteUrl()).host,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
