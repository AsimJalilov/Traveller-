import type { PublicHolidayPeriod } from '@travelapp/db';
import { holidayName, type Locale } from '@travelapp/i18n';
import { tryRestSpan, holidayDealStatus, daysUntil, spanDays } from '@travelapp/core';

/** Public period JSON: dates and typed days only, never verification data. */
export function periodJson(p: PublicHolidayPeriod, locale: Locale, today: string) {
  return {
    id: p.id,
    year: p.year,
    kind: p.kind,
    lunar: p.lunar,
    name: holidayName(locale, p.names),
    names: p.names,
    restStart: p.restStart,
    restEnd: p.restEnd,
    days: tryRestSpan(p)?.days ?? [],
    holidayDates: p.holidayDates,
    transferredRestDates: p.transferredRestDates,
    workingSaturdays: p.workingSaturdays,
    spanDays: spanDays(p),
    daysUntil: daysUntil(p, today),
    dealStatus: holidayDealStatus(p, today),
  };
}
