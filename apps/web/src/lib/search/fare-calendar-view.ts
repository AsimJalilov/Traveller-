import 'server-only';
import type { FareCell } from '@travelapp/core';
import {
  format,
  formatDate,
  formatMoney,
  formatNumber,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { tryRestSpan } from '@travelapp/core';
import type { PublicHolidayPeriod } from '@travelapp/db';
import { holidayName, holidayRange } from '@travelapp/i18n';
import type { CalendarCellView, CellHolidayView } from '@/components/fare-calendar/types';
import type { FareCalendarData } from './fare-calendar';
import { partnerHref } from './search';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Monday-first short and long weekday names (1 Jan 2024 was a Monday). */
export function weekdayNames(locale: Locale) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2024, 0, 1 + i));
    return {
      short: formatDate(locale, d, { weekday: 'short' }),
      long: formatDate(locale, d, { weekday: 'long' }),
    };
  });
}

export const monthLabel = (locale: Locale, month: string) =>
  formatDate(locale, day(`${month}-01`), { month: 'long', year: 'numeric' });

/** Every cell with its texts and links (alert form, new trip, partner via `/go`). */
/** Rest day → marker, for published periods only. */
export function holidayDayMap(
  periods: readonly PublicHolidayPeriod[],
  locale: Locale,
  t: Messages,
): Map<string, CellHolidayView> {
  const out = new Map<string, CellHolidayView>();
  for (const p of periods) {
    const span = tryRestSpan(p);
    if (!span) continue;
    const name = holidayName(locale, p.names);
    const view: CellHolidayView = {
      id: p.id,
      short: p.kind === 'other' ? name : t.holidays.kind[p.kind],
      name,
      line: format(t.holidays.calendarDayLine, {
        name,
        range: holidayRange(locale, p.restStart, p.restEnd),
      }),
      href: `/${locale}/holidays/${p.id}`,
    };
    for (const d of span.days) if (!out.has(d.date)) out.set(d.date, view);
  }
  return out;
}

export function calendarCells(
  data: FareCalendarData,
  locale: Locale,
  t: Messages,
  holidays: Map<string, CellHolidayView> = new Map(),
): CalendarCellView[][] {
  const c = t.calendar;
  const r = t.search.results;
  const { query, currency } = data;
  const money = (cents: number) => formatMoney(locale, cents, currency);
  const long = (iso: string) => formatDate(locale, day(iso), { day: 'numeric', month: 'long' });
  // Same weekday shorthand as the grid header.
  const weekdays = weekdayNames(locale);
  const short = (iso: string) =>
    `${weekdays[(day(iso).getUTCDay() + 6) % 7]?.short ?? ''}, ${formatDate(locale, day(iso), { day: 'numeric', month: 'short' })}`;

  const cell = (x: FareCell): CalendarCellView => {
    const base = {
      date: x.date,
      day: Number(x.date.slice(8, 10)),
      inMonth: x.inMonth,
      past: x.past,
      band: x.band,
      cheapest: x.cheapest,
    };
    const f = x.fare;
    if (!f || !x.band)
      return {
        ...base,
        label: format(x.past ? c.cellPast : c.cellNoData, { date: long(x.date) }),
        bandText: null,
        fare: null,
      };
    const priceText = money(f.pricePerPersonCents);
    const transfers = f.transfers === 0 ? r.direct : plural(locale, r.transfers, f.transfers);
    const usd = data.providerCents[x.date] ?? 0;
    return {
      ...base,
      label: format(x.cheapest ? c.cellLabelCheapest : c.cellLabel, {
        date: long(x.date),
        price: priceText,
        band: c.band[x.band],
      }),
      bandText: x.cheapest ? c.legend.cheapest : c.legend[x.band],
      fare: {
        cents: f.pricePerPersonCents,
        returnDate: f.returnDate,
        priceText,
        compactText: formatNumber(locale, Math.round(f.pricePerPersonCents / 100), {
          notation: 'compact',
          maximumFractionDigits: 1,
        }),
        fromText: format(c.from, { amount: priceText }),
        rangeText: `${short(x.date)} → ${short(f.returnDate)}`,
        departText: short(x.date),
        returnText: short(f.returnDate),
        detailText: f.airline ? `${f.airline} · ${transfers}` : transfers,
        alertHref: `/${locale}/alerts?${new URLSearchParams({
          origin: query.origin,
          destination: query.countryCode,
          departFrom: x.date,
          departTo: x.date,
          nights: String(query.nights),
          // The alert form takes the provider price (USD) and shows it in the user currency.
          maxPrice: String(Math.max(10, Math.ceil(usd / 100))),
        })}#new`,
        tripHref: `/${locale}/trips/new?${new URLSearchParams({
          destination: query.countryCode,
          start: x.date,
          end: f.returnDate,
          origin: query.origin,
        })}`,
        flightHref: partnerHref(data.provider, 'flight', query.countryCode, f.bookingUrl),
      },
    };
  };
  const withHoliday = (x: FareCell): CalendarCellView => {
    const v = cell(x);
    const h = x.inMonth ? holidays.get(x.date) : undefined;
    if (!h) return v;
    const d = long(x.date);
    return { ...v, holiday: h, label: v.label.replace(d, `${d}, ${h.name}`) };
  };
  return data.calendar.weeks.map((w) => w.map(withHoliday));
}
