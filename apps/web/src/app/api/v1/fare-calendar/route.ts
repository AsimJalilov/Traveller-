import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, parseFareCalendarQuery } from '@travelapp/core';
import { format, getMessages, plural, regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { getFareCalendar, rawFareCalendarQuery } from '@/lib/search/fare-calendar';
import {
  calendarCells,
  monthLabel,
  weekdayNames,
  holidayDayMap,
} from '@/lib/search/fare-calendar-view';
import { publishedHolidays } from '@/lib/holidays';
import { partnerHref, todayUtc } from '@/lib/search/search';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

/**
 * Cheap-date calendar for the signed-in user: one month of the cheapest round trip per
 * departure day (`?origin&destination&month=YYYY-MM&nights`), prices per person in the user's
 * currency, Monday-first weeks. `destination` is an airport (TBS) or its country (GE).
 * Bearer auth required (401); `REQUEST_LIMITS.search` (429); 400 for a bad query.
 */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const sp = new URL(req.url).searchParams;
  const parsed = parseFareCalendarQuery(
    rawFareCalendarQuery((k) => sp.get(k), user, { origin: 'origin', destination: 'destination' }),
    todayUtc(),
  );
  if (!parsed.ok)
    return NextResponse.json(
      { error: 'invalid', field: parsed.field, fields: [parsed.field], code: parsed.code },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  const q = parsed.query;
  const data = await getFareCalendar(user, q);
  if (!data) return apiError('unavailable', 503);

  const locale = apiLocale(req, user.locale);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const dest = (await getDestinations(passport, locale))?.find((d) => d.code === q.countryCode);
  const visaType = dest?.type ?? null;
  const site = siteUrl();
  const t = getMessages(locale);
  return apiJson({
    origin: q.origin,
    destination: q.destination,
    countryCode: q.countryCode,
    countryName: dest?.name ?? regionName(locale, q.countryCode),
    flag: dest?.flag ?? '',
    slug: dest?.slug ?? null,
    visaType,
    visaFree: visaType === 'visa_free',
    month: q.month,
    nights: q.nights,
    minMonth: data.months.first,
    maxMonth: data.months.last,
    currency: data.currency,
    isMock: data.isMock,
    pricedDays: data.calendar.pricedDays,
    cheapestCents: data.calendar.cheapestCents,
    // Texts formatted here: Hermes lacks Azerbaijani number and date formats.
    monthLabel: monthLabel(locale, q.month),
    weekdays: weekdayNames(locale),
    nightsText: plural(locale, t.calendar.nightsCount, q.nights),
    currencyNote: format(t.calendar.perPerson, { currency: data.currency }),
    weeks: calendarCells(data, locale, t, holidayDayMap(await publishedHolidays(), locale, t)).map(
      (w, wi) =>
        w.map((c, ci) => {
          const raw = data.calendar.weeks[wi]?.[ci]?.fare ?? null;
          return {
            date: c.date,
            day: c.day,
            inMonth: c.inMonth,
            past: c.past,
            band: c.band,
            cheapest: c.cheapest,
            label: c.label,
            bandText: c.bandText,
            holiday: c.holiday
              ? {
                  id: c.holiday.id,
                  short: c.holiday.short,
                  name: c.holiday.name,
                  line: c.holiday.line,
                }
              : null,
            fare:
              c.fare && raw
                ? {
                    returnDate: c.fare.returnDate,
                    priceCents: c.fare.cents,
                    priceText: c.fare.priceText,
                    compactText: c.fare.compactText,
                    fromText: c.fare.fromText,
                    rangeText: c.fare.rangeText,
                    detailText: c.fare.detailText,
                    airline: raw.airline,
                    transfers: raw.transfers,
                    flightUrl:
                      site + partnerHref(data.provider, 'flight', q.countryCode, raw.bookingUrl),
                  }
                : null,
          };
        }),
    ),
  });
}
