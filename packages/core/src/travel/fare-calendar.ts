import { z } from 'zod';
import { DESTINATION_AIRPORTS, IATA_CODE } from './airports';
import { addDays } from './money';
import type { DayFare } from './providers';

/** Trip-length chips (nights) and the default. */
export const FARE_CALENDAR_NIGHTS = [3, 5, 7, 10, 14] as const;
export type FareCalendarNights = (typeof FARE_CALENDAR_NIGHTS)[number];
export const FARE_CALENDAR_DEFAULT_NIGHTS: FareCalendarNights = 7;
/** Months after the current one that can be shown (current + 11). */
export const FARE_CALENDAR_MONTHS_AHEAD = 11;
export const FARE_CALENDAR_DEFAULT_ORIGIN = 'GYD';

export type FareBand = 'cheap' | 'mid' | 'high';

export interface FareCell {
  date: string;
  /** False for the leading/trailing days of the neighbouring months. */
  inMonth: boolean;
  past: boolean;
  fare: DayFare | null;
  band: FareBand | null;
  cheapest: boolean;
}

export interface FareCalendar {
  month: string;
  /** Monday-first weeks of 7 cells. */
  weeks: FareCell[][];
  /** Priced, non-past days of the month. */
  pricedDays: number;
  cheapestCents: number | null;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * First and last month the calendar may show: the current month, up to 11 months after the
 * default month (so when the current month is nearly over, twelve full months stay reachable).
 */
export function fareCalendarMonthRange(today: string) {
  const first = monthOf(today);
  return { first, last: addMonths(fareCalendarDefaultMonth(today), FARE_CALENDAR_MONTHS_AHEAD) };
}

/** The twelve months "Ən ucuz vaxt" compares: the default month and the 11 after it. */
export function bestTimeWindow(today: string): string[] {
  const start = fareCalendarDefaultMonth(today);
  return Array.from({ length: FARE_CALENDAR_MONTHS_AHEAD + 1 }, (_, i) => addMonths(start, i));
}

/** Below this many bookable days left (today included), the calendar opens next month. */
export const FARE_CALENDAR_MIN_DAYS_LEFT = 10;

/** Month shown when none is asked for: this month, or the next one near the month's end. */
export function fareCalendarDefaultMonth(today: string): string {
  const month = monthOf(today);
  const [y, m] = month.split('-').map(Number) as [number, number];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const left = daysInMonth - Number(today.slice(8, 10)) + 1;
  return left < FARE_CALENDAR_MIN_DAYS_LEFT ? addMonths(month, 1) : month;
}

/** Country of a destination airport (reverse of `DESTINATION_AIRPORTS`). */
export function destinationCountry(airport: string): string | null {
  for (const [country, code] of Object.entries(DESTINATION_AIRPORTS))
    if (code === airport) return country;
  return null;
}

/** The chip nearest to any trip length (links from search results with other lengths). */
export function nearestCalendarNights(nights: number): FareCalendarNights {
  let best: FareCalendarNights = FARE_CALENDAR_DEFAULT_NIGHTS;
  for (const n of FARE_CALENDAR_NIGHTS)
    if (Math.abs(n - nights) < Math.abs(best - nights)) best = n;
  return best;
}

/**
 * Builds the month grid: Monday-first weeks; bands by tertiles of the priced, non-past days
 * (all `mid` with fewer than 3); every priced day at the minimum price is `cheapest`, so the
 * marker always points at `cheapestCents` — also when the bookable days left all cost the same
 * (e.g. the last two days of the month).
 */
export function buildFareCalendar(month: string, fares: DayFare[], today: string): FareCalendar {
  const first = `${month}-01`;
  const byDate = new Map(fares.filter((f) => f.date.startsWith(month)).map((f) => [f.date, f]));
  const days: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);

  const live = days.flatMap((d) => {
    const f = byDate.get(d);
    return f && d >= today ? [f.pricePerPersonCents] : [];
  });
  const sorted = [...live].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0] ?? null;
  const cheapCut = n >= 3 ? (sorted[Math.ceil(n / 3) - 1] ?? 0) : 0;
  const midCut = n >= 3 ? (sorted[Math.ceil((2 * n) / 3) - 1] ?? 0) : 0;
  const bandOf = (cents: number): FareBand =>
    n < 3 ? 'mid' : cents <= cheapCut ? 'cheap' : cents <= midCut ? 'mid' : 'high';

  // Monday = 0 … Sunday = 6.
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells: FareCell[] = [];
  const blank = (date: string): FareCell => ({
    date,
    inMonth: false,
    past: date < today,
    fare: null,
    band: null,
    cheapest: false,
  });
  for (let i = lead; i > 0; i--) cells.push(blank(addDays(first, -i)));
  for (const date of days) {
    const past = date < today;
    const fare = past ? null : (byDate.get(date) ?? null);
    cells.push({
      date,
      inMonth: true,
      past,
      fare,
      band: fare ? bandOf(fare.pricePerPersonCents) : null,
      cheapest: !!fare && fare.pricePerPersonCents === min,
    });
  }
  while (cells.length % 7 !== 0)
    cells.push(blank(addDays(cells[cells.length - 1]?.date ?? first, 1)));

  const weeks: FareCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { month, weeks, pricedDays: n, cheapestCents: min };
}

const iata = (code: string) => z.string().trim().toUpperCase().regex(IATA_CODE, code);

/**
 * Calendar query. `destination` is a destination airport (`TBS`) or its country (`GE`).
 * Months outside [current, current + 11] are refused.
 */
export function fareCalendarQuerySchema(today: string) {
  const { first, last } = fareCalendarMonthRange(today);
  return z
    .object({
      origin: iata('origin_invalid'),
      destination: z
        .string()
        .trim()
        .toUpperCase()
        .transform((v, ctx) => {
          const airport = /^[A-Z]{2}$/.test(v) ? DESTINATION_AIRPORTS[v] : v;
          const country = airport ? destinationCountry(airport) : null;
          if (!airport || !country) {
            ctx.addIssue({ code: 'custom', message: 'destination_invalid' });
            return z.NEVER;
          }
          return { airport, country };
        }),
      month: z
        .string()
        .regex(MONTH, 'month_invalid')
        .refine((m) => m >= first && m <= last, 'month_out_of_range')
        .default(fareCalendarDefaultMonth(today)),
      nights: z.coerce
        .number('nights_invalid')
        .refine(
          (n): n is FareCalendarNights => (FARE_CALENDAR_NIGHTS as readonly number[]).includes(n),
          'nights_invalid',
        )
        .default(FARE_CALENDAR_DEFAULT_NIGHTS),
    })
    .refine((q) => q.origin !== q.destination.airport, {
      path: ['destination'],
      message: 'same_route',
    });
}

export interface FareCalendarQuery {
  origin: string;
  destination: string;
  countryCode: string;
  month: string;
  nights: FareCalendarNights;
}

export type FareCalendarQueryResult =
  { ok: true; query: FareCalendarQuery } | { ok: false; field: string; code: string };

/** Parses raw query params; empty values fall back to the defaults. */
export function parseFareCalendarQuery(
  raw: {
    origin?: string | null;
    destination?: string | null;
    month?: string | null;
    nights?: string | null;
  },
  today: string,
): FareCalendarQueryResult {
  const blank = (v: string | null | undefined) => (v ? v : undefined);
  const r = fareCalendarQuerySchema(today).safeParse({
    origin: blank(raw.origin) ?? FARE_CALENDAR_DEFAULT_ORIGIN,
    destination: raw.destination ?? '',
    month: blank(raw.month),
    nights: blank(raw.nights),
  });
  if (!r.success) {
    const issue = r.error.issues[0];
    return {
      ok: false,
      field: String(issue?.path[0] ?? 'query'),
      code: issue?.message ?? 'invalid',
    };
  }
  const { origin, destination, month, nights } = r.data;
  return {
    ok: true,
    query: {
      origin,
      destination: destination.airport,
      countryCode: destination.country,
      month,
      nights: nights as FareCalendarNights,
    },
  };
}

/** Web path of the calendar (`/az/calendar?from=GYD&to=TBS&month=2027-01&nights=7`). */
export function fareCalendarPath(
  locale: string,
  q: { origin: string; destination: string; month?: string; nights?: number },
): string {
  const p = new URLSearchParams({ from: q.origin, to: q.destination });
  if (q.month) p.set('month', q.month);
  const asked = q.nights ?? FARE_CALENDAR_DEFAULT_NIGHTS;
  const nights = nearestCalendarNights(asked);
  p.set('nights', String(nights));
  // Not a chip: the page says "6 gecə yoxdur, 5 gecə göstərilir".
  if (nights !== asked) p.set('asked', String(asked));
  return `/${locale}/calendar?${p}`;
}
