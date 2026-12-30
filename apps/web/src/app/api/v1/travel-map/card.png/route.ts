import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, cardModel } from '@travelapp/core';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiError, apiLocale, apiUserOrSession } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { siteUrl } from '@/lib/seo';
import { travelMapOff } from '@/lib/travel-map/api';
import { cardName, renderCard } from '@/lib/travel-map/card';
import { mapView } from '@/lib/travel-map/data';
import { parseCardQuery } from '@/lib/travel-map/input';

/**
 * The user's share card (private or public map alike), generated on request and never stored:
 * `?format=story|square` and the options as 0/1 (default: the saved choice). The logo is always
 * drawn. 30 per user per 10 minutes (429 `rate_limited`).
 */
export async function GET(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUserOrSession(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.travelMapCard, user.id)))
    return apiError('rate_limited', 429);
  const locale = apiLocale(req, user.locale);
  const saved = await travelMapRepo.getSettings(getPrisma(), user.id);
  const q = parseCardQuery(new URL(req.url).searchParams, saved.options);
  const view = await mapView(
    {
      userId: user.id,
      displayName: user.displayName,
      passportCode: user.passports[0]?.countryCode ?? null,
      options: q.options,
    },
    locale,
  );
  return renderCard({
    model: cardModel(view, cardName(locale), locale),
    format: q.format,
    locale,
    host: new URL(siteUrl()).host,
  });
}
