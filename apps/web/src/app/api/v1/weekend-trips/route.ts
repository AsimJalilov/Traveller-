import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { partnerHref } from '@/lib/search/search';
import { getWeekendTrips } from '@/lib/search/weekend';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

/**
 * Weekend trips (next 4 Fri → Sun, visa-free only, 3 per weekend) for the signed-in user;
 * same data as the web home page. Bearer auth required.
 */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const locale = apiLocale(req, user.locale);
  const trips = await getWeekendTrips(user);
  if (!trips) return apiError('unavailable', 503);
  const destinations = await getDestinations(trips.passport, locale);
  const byCode = new Map((destinations ?? []).map((d) => [d.code, d]));
  const site = siteUrl();
  return apiJson({
    origin: trips.origin,
    passport: trips.passport,
    currency: trips.currency,
    isMock: trips.isMock,
    weekends: trips.weekends.map((w) => ({
      departDate: w.departDate,
      returnDate: w.returnDate,
      options: w.options.map((o) => {
        const d = byCode.get(o.destinationCode);
        return {
          destinationCode: o.destinationCode,
          name: d?.name ?? o.destinationCode,
          flag: d?.flag ?? '',
          slug: d?.slug ?? null,
          visaType: o.visa.type,
          departDate: o.departDate,
          returnDate: o.returnDate,
          nights: o.nights,
          transfers: o.flight.transfers,
          flightTotalCents: o.flightTotalCents,
          hotelTotalCents: o.hotelTotalCents,
          totalCents: o.totalCents,
          flightUrl:
            site + partnerHref(o.flight.provider, 'flight', o.destinationCode, o.flight.bookingUrl),
          hotelUrl:
            site + partnerHref(o.hotel.provider, 'hotel', o.destinationCode, o.hotel.bookingUrl),
        };
      }),
    })),
  });
}
