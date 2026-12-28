/**
 * "Ən ucuz vaxt": which month and which season is cheapest for one route. Everything here is
 * pure and deterministic — every price, ranking and confidence level comes from our own data.
 * The AI model only rewords the result (see `../advisor`), it never computes a price.
 */
import { z } from 'zod';
import { visaLeadCheck, VISA_LEAD_DAYS_DEFAULT, type VisaLead } from '../holidays/holidays';
import type { VisaType } from '../visa/types';
import { DESTINATION_AIRPORTS, IATA_CODE } from './airports';
import {
  FARE_CALENDAR_DEFAULT_NIGHTS,
  FARE_CALENDAR_DEFAULT_ORIGIN,
  FARE_CALENDAR_NIGHTS,
  nearestCalendarNights,
  bestTimeWindow,
  destinationCountry,
  type FareCalendarNights,
} from './fare-calendar';
import { TRAVEL_STYLES, type EstimateLine, type HotelTier, type TravelStyle } from './estimate';

export const SEASONS = {
  winter: [12, 1, 2],
  spring: [3, 4, 5],
  summer: [6, 7, 8],
  autumn: [9, 10, 11],
} as const;
export type Season = keyof typeof SEASONS;
export const SEASON_ORDER: readonly Season[] = ['winter', 'spring', 'summer', 'autumn'];

export type Confidence = 'good' | 'medium' | 'low' | 'none';
const CONFIDENCE_ORDER: Record<Confidence, number> = { none: 0, low: 1, medium: 2, good: 3 };

/** Month thresholds: ≥ 15 priced days (+ hotel) = good, 6–14 = medium, 1–5 = low. */
export const BEST_TIME_GOOD_DAYS = 15;
export const BEST_TIME_MEDIUM_DAYS = 6;
/** Totals within this share of each other are "about the same". */
export const BEST_TIME_TIE_PERCENT = 3;
export const BEST_TIME_MAX_TRAVELLERS = 6;
export const BEST_TIME_DEFAULT_STYLE: TravelStyle = 'budget';

const pad = (n: number) => String(n).padStart(2, '0');
const monthNumber = (month: string) => Number(month.slice(5, 7));
const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const wholeUnits = (cents: number) => Math.round(cents / 100) * 100;
const ceilUnits = (cents: number) => Math.ceil(cents / 100) * 100;

export const seasonOf = (month: string): Season =>
  SEASON_ORDER.find((s) => (SEASONS[s] as readonly number[]).includes(monthNumber(month))) ??
  'winter';

// ---------------------------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------------------------

export interface BestTimeQuery {
  origin: string;
  /** Destination airport (TBS). */
  destination: string;
  countryCode: string;
  nights: FareCalendarNights;
  travellers: number;
  style: TravelStyle;
}

export type BestTimeQueryResult =
  | { ok: true; query: BestTimeQuery }
  | { ok: false; field: string; code: string; countryCode?: string };

const iata = (code: string) => z.string().trim().toUpperCase().regex(IATA_CODE, code);

const querySchema = z.object({
  origin: iata('origin_invalid'),
  nights: z.coerce
    .number('nights_invalid')
    .refine(
      (n): n is FareCalendarNights => (FARE_CALENDAR_NIGHTS as readonly number[]).includes(n),
      'nights_invalid',
    )
    .default(FARE_CALENDAR_DEFAULT_NIGHTS),
  travellers: z.coerce
    .number('travellers_invalid')
    .int('travellers_invalid')
    .min(1, 'travellers_invalid')
    .max(BEST_TIME_MAX_TRAVELLERS, 'travellers_invalid')
    .default(1),
  style: z.enum(TRAVEL_STYLES, 'style_invalid').default(BEST_TIME_DEFAULT_STYLE),
});

/**
 * `to` is a destination airport (TBS) or its country (GE). A country without an airport gives
 * `no_airport` with its code (the page then points to the budget calculator).
 */
export function parseBestTimeQuery(raw: {
  to?: string | null;
  from?: string | null;
  nights?: string | null;
  travellers?: string | null;
  style?: string | null;
}): BestTimeQueryResult {
  const blank = (v: string | null | undefined) => (v ? v : undefined);
  const to = (raw.to ?? '').trim().toUpperCase();
  let airport: string | undefined;
  let country: string | null = null;
  if (/^[A-Z]{2}$/.test(to)) {
    airport = DESTINATION_AIRPORTS[to];
    if (!airport) return { ok: false, field: 'to', code: 'no_airport', countryCode: to };
    country = to;
  } else if (IATA_CODE.test(to)) {
    airport = to;
    country = destinationCountry(to);
  }
  if (!airport || !country) return { ok: false, field: 'to', code: 'destination_invalid' };

  const r = querySchema.safeParse({
    origin: blank(raw.from) ?? FARE_CALENDAR_DEFAULT_ORIGIN,
    nights: blank(raw.nights),
    travellers: blank(raw.travellers),
    style: blank(raw.style),
  });
  if (!r.success) {
    const issue = r.error.issues[0];
    return {
      ok: false,
      field: String(issue?.path[0] ?? 'query'),
      code: issue?.message ?? 'invalid',
    };
  }
  if (r.data.origin === airport) return { ok: false, field: 'to', code: 'same_route' };
  return {
    ok: true,
    query: {
      origin: r.data.origin,
      destination: airport,
      countryCode: country,
      nights: r.data.nights as FareCalendarNights,
      travellers: r.data.travellers,
      style: r.data.style,
    },
  };
}

/** Web path (`/az/best-time?to=TBS&from=GYD&nights=7&travellers=1&style=budget`). */
export function bestTimePath(
  locale: string,
  q: Partial<Omit<BestTimeQuery, 'countryCode' | 'nights'>> & {
    destination: string;
    nights?: number;
  },
): string {
  const p = new URLSearchParams({ to: q.destination });
  if (q.origin) p.set('from', q.origin);
  p.set(
    'nights',
    String(q.nights ? nearestCalendarNights(q.nights) : FARE_CALENDAR_DEFAULT_NIGHTS),
  );
  p.set('travellers', String(q.travellers ?? 1));
  p.set('style', q.style ?? BEST_TIME_DEFAULT_STYLE);
  return `/${locale}/best-time?${p}`;
}

/** Redis key of one outlook (shared by everyone with the same query and currency). */
export const bestTimeCacheKey = (
  q: BestTimeQuery,
  k: { flights: string; hotels: string; currency: string; firstMonth: string },
) =>
  `besttime:${k.flights}:${k.hotels}:${q.origin}:${q.destination}:${q.nights}:${q.travellers}:${q.style}:${k.currency}:${k.firstMonth}`;

// ---------------------------------------------------------------------------------------------
// Outlook
// ---------------------------------------------------------------------------------------------

/** One window month as loaded: prices already in the display currency (whole units). */
export interface MonthInput {
  month: string;
  /** The flight provider failed for this month. */
  failed: boolean;
  /** Cheapest round trip per departure day, one adult. */
  fares: { date: string; cents: number }[];
  /** Hotel for everyone on the cheapest day, null when unknown / not included. */
  hotel: { totalCents: number; tier: HotelTier } | null;
}

export interface HolidayInput {
  id: string;
  kind: string;
  /** Localized name for the UI (the model gets the English name in the facts). */
  name: string;
  factsName: string;
  restStart: string;
  restEnd: string;
  days: number;
}

export interface BestTimeInput {
  query: BestTimeQuery;
  currency: string;
  isMock: boolean;
  /** False in production until a hotel provider exists: "Otel daxil deyil", not an error. */
  hotelsIncluded: boolean;
  months: MonthInput[];
  /** Daily costs for everyone and the whole trip; null without a country guide. */
  dailyCents: number | null;
  holidays: HolidayInput[];
  visa: { type: VisaType | null; typicalProcessingDays: number | null; defaultLeadDays?: number };
  /** Usual price in price-watch checks on this route (context only, never ranked). */
  routeUsualCents: number | null;
  destinationName: string;
}

export interface MonthOutlook {
  month: string;
  pricedDays: number;
  totalDays: number;
  failed: boolean;
  /** Per person. */
  flight: { minCents: number; medianCents: number; cheapestDate: string } | null;
  hotel: { totalCents: number; perPersonCents: number; tier: HotelTier } | null;
  dailyCents: number | null;
  dailyPerPersonCents: number | null;
  /** Everyone, median day / cheapest day. Null when the month has no priced day. */
  typicalTotalCents: number | null;
  fromTotalCents: number | null;
  /** Typical total per person (what the ranking uses). */
  perPersonCents: number | null;
  /** Cheapest-day total per person. */
  fromPerPersonCents: number | null;
  missing: EstimateLine[];
  confidence: Confidence;
  holidays: {
    id: string;
    kind: string;
    name: string;
    factsName: string;
    start: string;
    end: string;
    days: number;
  }[];
  /** Visa-required destinations only. `ok: false` = may not be ready; ranked last. */
  visaLead: VisaLead | null;
  rank: number | null;
  tieWith: string[];
}

export interface SeasonOutlook {
  season: Season;
  months: string[];
  typicalTotalCents: number | null;
  confidence: Confidence;
  rank: number | null;
}

export type OutlookReason = 'ok' | 'thin_data' | 'no_data';

export interface BestTimeOutlook {
  origin: string;
  destination: string;
  countryCode: string;
  destinationName: string;
  nights: number;
  travellers: number;
  style: TravelStyle;
  currency: string;
  months: MonthOutlook[];
  seasons: SeasonOutlook[];
  winner: { month: string; season: Season | null; tieWith: string | null } | null;
  reason: OutlookReason;
  isMock: boolean;
  hotelsIncluded: boolean;
  /** Visa type and the lead time used for the warning (visa-required only). */
  visa: { type: VisaType | null; leadDays: number | null; basis: 'rule' | 'default' | null };
  routeUsualCents: number | null;
  /** True when every month failed to load. */
  allFailed: boolean;
  dataVersion: string;
}

function median(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** FNV-1a over a string, as 8 hex chars (stable across runs and machines). */
export function stableHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const within = (a: number, b: number) =>
  Math.abs(a - b) <= (Math.min(a, b) * BEST_TIME_TIE_PERCENT) / 100;

function monthConfidence(pricedDays: number, hotel: boolean, isMock: boolean): Confidence {
  let c: Confidence =
    pricedDays === 0
      ? 'none'
      : pricedDays < BEST_TIME_MEDIUM_DAYS
        ? 'low'
        : pricedDays >= BEST_TIME_GOOD_DAYS && hotel
          ? 'good'
          : 'medium';
  if (isMock && c === 'good') c = 'medium';
  return c;
}

/**
 * Builds the outlook from loaded months. Pure: the same input always gives the same output.
 * Months are ranked by typical total per person (median day), visa-late months after the
 * reachable ones; seasons by the median of their ranked months.
 */
export function buildOutlook(input: BestTimeInput, today: string): BestTimeOutlook {
  const { query, isMock } = input;
  const trav = query.travellers;
  const leadDefault = input.visa.defaultLeadDays ?? VISA_LEAD_DAYS_DEFAULT;

  const months: MonthOutlook[] = input.months.map((m) => {
    const live = m.failed
      ? []
      : m.fares.filter((f) => f.date >= today && f.date.startsWith(m.month));
    const prices = live.map((f) => f.cents).sort((a, b) => a - b);
    const pricedDays = prices.length;
    const cheapest = [...live].sort((a, b) => a.cents - b.cents || a.date.localeCompare(b.date))[0];
    const flight =
      cheapest && pricedDays > 0
        ? {
            minCents: cheapest.cents,
            medianCents: wholeUnits(median(prices)),
            cheapestDate: cheapest.date,
          }
        : null;
    const hotel =
      input.hotelsIncluded && m.hotel && flight
        ? {
            totalCents: m.hotel.totalCents,
            perPersonCents: wholeUnits(m.hotel.totalCents / trav),
            tier: m.hotel.tier,
          }
        : null;
    const dailyCents = flight ? input.dailyCents : null;
    const missing: EstimateLine[] = [];
    if (!flight) missing.push('flight');
    if (!hotel) missing.push('hotel');
    if (input.dailyCents === null) missing.push('daily');
    const rest = (hotel?.totalCents ?? 0) + (dailyCents ?? 0);
    const typicalTotalCents = flight ? flight.medianCents * trav + rest : null;
    const fromTotalCents = flight ? flight.minCents * trav + rest : null;
    const first = `${m.month}-01`;
    const last = `${m.month}-${pad(daysInMonth(m.month))}`;
    const startsOn = first < today ? today : first;
    return {
      month: m.month,
      pricedDays,
      totalDays: daysInMonth(m.month),
      failed: m.failed,
      flight,
      hotel,
      dailyCents,
      dailyPerPersonCents: dailyCents === null ? null : wholeUnits(dailyCents / trav),
      typicalTotalCents,
      fromTotalCents,
      perPersonCents: typicalTotalCents === null ? null : ceilUnits(typicalTotalCents / trav),
      fromPerPersonCents: fromTotalCents === null ? null : ceilUnits(fromTotalCents / trav),
      missing,
      confidence: monthConfidence(pricedDays, hotel !== null, isMock),
      holidays: input.holidays
        .filter((h) => h.restStart <= last && h.restEnd >= first)
        .sort((a, b) => a.restStart.localeCompare(b.restStart))
        .map((h) => ({
          id: h.id,
          kind: h.kind,
          name: h.name,
          factsName: h.factsName,
          start: h.restStart,
          end: h.restEnd,
          days: h.days,
        })),
      visaLead: input.visa.type
        ? visaLeadCheck(
            input.visa.type,
            input.visa.typicalProcessingDays,
            startsOn,
            today,
            leadDefault,
          )
        : null,
      rank: null,
      tieWith: [],
    };
  });

  // Ranking: reachable months first, then visa-late ones; cheaper first; month order breaks ties.
  const ranked = months
    .filter((m) => m.perPersonCents !== null)
    .sort(
      (a, b) =>
        Number(a.visaLead?.ok === false) - Number(b.visaLead?.ok === false) ||
        (a.perPersonCents ?? 0) - (b.perPersonCents ?? 0) ||
        a.month.localeCompare(b.month),
    );
  ranked.forEach((m, i) => {
    m.rank = i + 1;
  });
  for (const m of ranked)
    m.tieWith = ranked
      .filter(
        (o) =>
          o !== m &&
          (o.visaLead?.ok === false) === (m.visaLead?.ok === false) &&
          within(o.perPersonCents ?? 0, m.perPersonCents ?? 0),
      )
      .map((o) => o.month)
      .sort();

  const seasons: SeasonOutlook[] = SEASON_ORDER.map((season) => {
    const own = months.filter((m) => seasonOf(m.month) === season);
    const rankedOwn = own.filter((m) => m.rank !== null);
    const values = rankedOwn.map((m) => m.perPersonCents ?? 0).sort((a, b) => a - b);
    const good = own.filter((m) => m.confidence === 'good').length;
    return {
      season,
      months: own.map((m) => m.month).sort(),
      typicalTotalCents: values.length ? ceilUnits(median(values)) : null,
      confidence: (rankedOwn.length < 2
        ? rankedOwn.length
          ? 'low'
          : 'none'
        : good >= 2
          ? 'good'
          : 'medium') as Confidence,
      rank: null as number | null,
    };
  });
  seasons
    .filter((s) => s.typicalTotalCents !== null)
    .sort(
      (a, b) =>
        (a.typicalTotalCents ?? 0) - (b.typicalTotalCents ?? 0) ||
        SEASON_ORDER.indexOf(a.season) - SEASON_ORDER.indexOf(b.season),
    )
    .forEach((s, i) => {
      s.rank = i + 1;
    });

  const top = ranked[0];
  const reason: OutlookReason = !top
    ? 'no_data'
    : CONFIDENCE_ORDER[top.confidence] >= CONFIDENCE_ORDER.medium
      ? 'ok'
      : 'thin_data';
  const topSeason = seasons.find((s) => s.rank === 1);
  const tie = top?.tieWith.find((t) => ranked.find((r) => r.month === t)?.rank === 2) ?? null;

  const firstLead = months.find((m) => m.visaLead)?.visaLead ?? null;
  return {
    origin: query.origin,
    destination: query.destination,
    countryCode: query.countryCode,
    destinationName: input.destinationName,
    nights: query.nights,
    travellers: trav,
    style: query.style,
    currency: input.currency,
    months,
    seasons,
    winner:
      reason === 'ok' && top
        ? {
            month: top.month,
            season:
              topSeason && CONFIDENCE_ORDER[topSeason.confidence] >= CONFIDENCE_ORDER.medium
                ? topSeason.season
                : null,
            tieWith: tie,
          }
        : null,
    reason,
    isMock,
    hotelsIncluded: input.hotelsIncluded,
    visa: {
      type: input.visa.type,
      leadDays: firstLead ? (firstLead.typicalProcessingDays ?? leadDefault) : null,
      basis: firstLead?.basis ?? null,
    },
    routeUsualCents: input.routeUsualCents,
    allFailed: input.months.length > 0 && input.months.every((m) => m.failed),
    dataVersion: stableHash(
      JSON.stringify([
        query,
        input.currency,
        input.isMock,
        input.hotelsIncluded,
        input.months,
        input.dailyCents,
        input.holidays.map((h) => [h.id, h.restStart, h.restEnd]),
        input.visa,
        input.routeUsualCents,
        today,
      ]),
    ),
  };
}

/** The window months for a day (re-exported for callers that only import this module). */
export const bestTimeMonths = bestTimeWindow;

// ---------------------------------------------------------------------------------------------
// Grounding for the model
// ---------------------------------------------------------------------------------------------

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const enMonth = (month: string) =>
  `${EN_MONTHS[monthNumber(month) - 1] ?? ''} ${month.slice(0, 4)}`;
const units = (cents: number) => String(Math.round(cents / 100));

/**
 * Deterministic grounding text: every fact the model may use, in English (the model answers in
 * the UI language). Contains no user data. Daily costs appear only when the country has a guide.
 */
export function outlookFacts(o: BestTimeOutlook): string {
  const cur = o.currency;
  const money = (c: number) => `${units(c)} ${cur}`;
  const lines: string[] = [];
  lines.push(
    `Route: ${o.origin} to ${o.destination} (${o.destinationName}). Trip: ${o.nights} nights, ${o.travellers} traveller(s), travel style ${o.style}.`,
  );
  lines.push(`All amounts are per person, rounded, in ${cur}.`);
  lines.push(
    o.isMock
      ? 'Prices are test prices (no real price source connected).'
      : 'Prices are cached partner prices from recent searches; the real price can differ.',
  );
  const included = ['flight'];
  if (o.hotelsIncluded) included.push('hotel');
  if (o.months.some((m) => m.dailyCents !== null)) included.push('daily costs');
  lines.push(`Lines included in totals: ${included.join(', ')}.`);
  if (!o.hotelsIncluded) lines.push('Hotel is NOT included in any total.');
  if (o.months.every((m) => m.missing.includes('daily')))
    lines.push('Daily costs are NOT included (no country guide); never state a daily cost.');
  if (o.reason === 'ok' && o.winner) {
    const tie = o.winner.tieWith ? ` (about the same as ${enMonth(o.winner.tieWith)})` : '';
    lines.push(`Result: cheapest month ${enMonth(o.winner.month)}${tie}.`);
    if (o.winner.season) lines.push(`Cheapest season: ${o.winner.season}.`);
  } else if (o.reason === 'thin_data') {
    lines.push('Result: too little price data — no cheapest month can be named.');
  } else {
    lines.push('Result: no prices found for this route.');
  }
  lines.push('Months in calendar order:');
  for (const m of o.months) {
    const name = `${m.month} ${enMonth(m.month)}`;
    if (m.failed) {
      lines.push(`- ${name}: failed to load, not ranked.`);
      continue;
    }
    if (!m.flight || m.perPersonCents === null || m.fromPerPersonCents === null) {
      lines.push(`- ${name}: no price data, not ranked.`);
      continue;
    }
    const parts = [
      `typical ${money(m.perPersonCents)}`,
      `from ${money(m.fromPerPersonCents)} on the cheapest day ${m.flight.cheapestDate}`,
      `flight typical ${money(m.flight.medianCents)} (cheapest day ${money(m.flight.minCents)})`,
    ];
    if (m.hotel) parts.push(`hotel ${money(m.hotel.perPersonCents)}`);
    if (m.dailyPerPersonCents !== null) parts.push(`daily costs ${money(m.dailyPerPersonCents)}`);
    parts.push(`priced days ${m.pricedDays} of ${m.totalDays}`);
    parts.push(`confidence ${m.confidence}`);
    if (m.rank !== null) parts.push(`rank ${m.rank}`);
    if (m.tieWith.length) parts.push(`about the same as ${m.tieWith.join(', ')}`);
    if (m.visaLead && !m.visaLead.ok) parts.push('visa may not be ready in time, ranked last');
    for (const h of m.holidays) {
      parts.push(
        `public holiday rest days ${h.start} to ${h.end} (${h.days} days, ${h.factsName})`,
      );
    }
    lines.push(`- ${name}: ${parts.join('; ')}.`);
  }
  lines.push('Seasons (fixed calendar months):');
  for (const s of o.seasons) {
    const head = `- ${s.season} (${s.months.join(', ')})`;
    lines.push(
      s.typicalTotalCents === null
        ? `${head}: no data, not ranked.`
        : `${head}: typical ${money(s.typicalTotalCents)}, confidence ${s.confidence}, rank ${s.rank ?? '-'}.`,
    );
  }
  if (o.visa.type === 'visa_required' && o.visa.leadDays !== null)
    lines.push(
      o.visa.basis === 'rule'
        ? `Visa: required; it usually takes about ${o.visa.leadDays} days; nearer months are ranked last.`
        : `Visa: required; we assume ${o.visa.leadDays} days (our own buffer, not an official figure); nearer months are ranked last.`,
    );
  else if (o.visa.type) lines.push(`Visa type: ${o.visa.type}.`);
  if (o.routeUsualCents !== null)
    lines.push(
      `Context only (not used in the ranking): usual price in price-watch checks on this route ${money(o.routeUsualCents)}.`,
    );
  return lines.join('\n');
}

const NUMBER = /\d+(?:[ \u00a0\u202f.,]\d{3})*(?:[.,]\d+)?/g;

/** Every number in a text, separators removed ("1 420" → "1420"; "4.5" → "45"). */
export function numbersIn(text: string): string[] {
  return (text.match(NUMBER) ?? []).map((n) => n.replace(/\D/g, '').replace(/^0+(?=\d)/, ''));
}

/**
 * Every number the AI may print: exactly the numbers that appear in the grounding facts (amounts,
 * dates, day counts, ranks, nights, travellers, years). Anything else in an answer is rejected.
 */
export function allowedNumbers(o: BestTimeOutlook): Set<string> {
  return new Set(numbersIn(outlookFacts(o)));
}

/** Every amount in the facts (whole units): a number next to a currency must be one of these. */
export function allowedAmounts(o: BestTimeOutlook): Set<string> {
  const out = new Set<string>();
  const add = (c: number | null | undefined) => {
    if (c !== null && c !== undefined) out.add(units(c));
  };
  for (const m of o.months) {
    add(m.perPersonCents);
    add(m.fromPerPersonCents);
    add(m.flight?.medianCents);
    add(m.flight?.minCents);
    add(m.hotel?.perPersonCents);
    add(m.dailyPerPersonCents);
  }
  for (const s of o.seasons) add(s.typicalTotalCents);
  add(o.routeUsualCents);
  return out;
}

const CURRENCY_WORDS =
  '(?:AZN|USD|EUR|GEL|TRY|₼|\\$|€|₾|₺|manat\\p{L}*|dollar\\p{L}*|dolar\\p{L}*|avro\\p{L}*|euro\\p{L}*|lira\\p{L}*|man\\.|манат\\p{L}*|доллар\\p{L}*|евро|лир\\p{L}*)';
const NUM = '\\d+(?:[ \\u00a0\\u202f.,]\\d{3})*(?:[.,]\\d+)?';
const AMOUNT_AFTER = new RegExp(`(${NUM})\\s?${CURRENCY_WORDS}`, 'giu');
const AMOUNT_BEFORE = new RegExp(`${CURRENCY_WORDS}\\s?(${NUM})`, 'giu');
const PERCENT = new RegExp(`${NUM}\\s?%|%\\s?${NUM}`, 'u');

/** Numbers written as money ("420 AZN", "€ 380", "420 manat") and whether a percent appears. */
export function moneyNumbersIn(text: string): { amounts: string[]; percent: boolean } {
  const amounts: string[] = [];
  for (const re of [AMOUNT_AFTER, AMOUNT_BEFORE])
    for (const m of text.matchAll(re)) amounts.push(...numbersIn(m[1] ?? ''));
  return { amounts, percent: PERCENT.test(text) };
}

/** Months of the window as `YYYY-MM`, in calendar order. */
export const outlookMonths = (o: BestTimeOutlook) => o.months.map((m) => m.month);

// ---------------------------------------------------------------------------------------------
// Route history (context line)
// ---------------------------------------------------------------------------------------------

/** Enough checks for a usual-price line: same bar as the buy-advice route rule. */
export const ROUTE_USUAL_MIN_CHECKS = 20;
export const ROUTE_USUAL_MIN_DATES = 5;

/** Median of price-watch checks on a route, or null with too few checks / dates. */
export function routeUsualCents(
  rows: readonly { priceCents: number; departDate: Date | string }[],
): number | null {
  const prices = rows.filter((r) => r.priceCents > 0).map((r) => r.priceCents);
  const dates = new Set(
    rows.map((r) =>
      (typeof r.departDate === 'string' ? r.departDate : r.departDate.toISOString()).slice(0, 10),
    ),
  );
  if (prices.length < ROUTE_USUAL_MIN_CHECKS || dates.size < ROUTE_USUAL_MIN_DATES) return null;
  return Math.round(median(prices.sort((a, b) => a - b)));
}

/** One anonymous monthly aggregate for `FareMonthSample` (no user data). */
export function fareMonthSample(fares: readonly { date: string; cents: number }[]) {
  const prices = fares.map((f) => f.cents).sort((a, b) => a - b);
  return {
    pricedDays: prices.length,
    minCents: prices[0] ?? null,
    medianCents: prices.length ? Math.round(median(prices)) : null,
  };
}
