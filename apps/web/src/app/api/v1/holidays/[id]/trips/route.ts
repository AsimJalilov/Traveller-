import { NextResponse } from 'next/server';
import {
  HOLIDAY_VISA_FILTERS,
  REQUEST_LIMITS,
  holidayDealStatus,
  isHolidayVisaFilter,
  pickHolidayTrips,
  searchFilterForChip,
} from '@travelapp/core';
import { getMessages } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import {
  getHolidayTrips,
  holidaySearchHref,
  holidaysToday,
  publishedHoliday,
  visaLeadDays,
} from '@/lib/holidays';
import { viewerPassportCheck } from '@/lib/passport';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { partnerHref } from '@/lib/search/search';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

/**
 * Cheapest flight + hotel trips for one published rest span (signed in). `?visa=` picks the
 * group (all | free | easy | required, default all); every chip is served from one cached
 * search. 409 `not_eligible` for short / past / ongoing / beyond-horizon spans.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/holidays/[id]/trips'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const visa = new URL(req.url).searchParams.get('visa') ?? 'all';
  if (!isHolidayVisaFilter(visa)) return apiError('visa_invalid', 400);
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const { id } = await ctx.params;
  const period = /^[A-Za-z0-9_-]{1,64}$/.test(id) ? await publishedHoliday(id) : null;
  if (!period) return apiError('not_found', 404);
  const today = holidaysToday();
  const status = holidayDealStatus(period, today);
  if (status !== 'ok') return apiJson({ error: 'not_eligible', reason: status }, { status: 409 });

  const trips = await getHolidayTrips(user, period);
  if (!trips) return apiError('unavailable', 503);
  const locale = apiLocale(req, user.locale);
  const t = getMessages(locale);
  const [destinations, pv] = await Promise.all([
    getDestinations(trips.passport, locale),
    viewerPassportCheck(user),
  ]);
  const byCode = new Map((destinations ?? []).map((d) => [d.code, d]));
  const site = siteUrl();
  const list = pickHolidayTrips(trips, visa, { today, defaultLeadDays: visaLeadDays() });
  return apiJson({
    periodId: period.id,
    origin: trips.origin,
    passport: trips.passport,
    currency: trips.currency,
    isMock: trips.isMock,
    restStart: period.restStart,
    restEnd: period.restEnd,
    visa,
    counts: trips.counts,
    filters: HOLIDAY_VISA_FILTERS,
    searchPath: holidaySearchHref(locale, trips.origin, period, searchFilterForChip(visa)),
    trips: list.map((o) => {
      const d = byCode.get(o.destinationCode);
      const check = pv.tripCheck({
        destinationCode: o.destinationCode,
        startDate: o.departDate,
        endDate: o.returnDate,
      });
      return {
        destinationCode: o.destinationCode,
        airport: o.airport,
        name: d?.name ?? o.destinationCode,
        flag: d?.flag ?? '',
        slug: d?.slug ?? null,
        group: o.group,
        visa: { type: o.visa.type, label: t.visaType[o.visa.type] },
        visaType: o.visa.type,
        lead: o.lead
          ? {
              ok: o.lead.ok,
              daysLeft: o.lead.daysLeft,
              typicalProcessingDays: o.lead.typicalProcessingDays,
            }
          : null,
        guidePath: d?.slug && o.group !== 'free' ? `/${locale}/visa/${d.slug}` : null,
        passportCheck: check.status,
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
        flightBookingUrl: o.flight.bookingUrl,
        hotelBookingUrl: o.hotel.bookingUrl,
      };
    }),
  });
}
