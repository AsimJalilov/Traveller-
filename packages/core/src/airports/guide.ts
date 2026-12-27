import { z } from 'zod';
import { CONTENT_LOCALES, pickLocalized, type LocalizedText } from '../checklist/checklist';
import { convertCents, type RateTable } from '../travel/currency';
import { DESTINATION_AIRPORTS, IATA_CODE } from '../travel/airports';
import { isValidSourceUrl } from '../visa/source';
import { GUIDE_SEED_VERIFIER, localizedDraft, missingLanguages } from '../visa-guide/content';
import {
  isAllowedGuideSource,
  isRefusedGuideSource,
  type GuideSourceHostEntry,
} from '../visa-guide/sources';
import { AIRPORT_SEED, GUIDE_MAIN_CITY } from './seed-data';

/**
 * Airport guide ("Hava limanı bələdçisi"): per-airport terminals, transport to the city with
 * approximate prices, and transit rules per passport. Client-safe (no Node imports).
 *
 * Admins edit a working copy; users only see the `published` snapshot, written when an admin
 * publishes with a clean problem list. A transit rule is shown only once an admin verified it;
 * there is no code path that says "no visa needed" without a verified rule.
 */

export const AIRPORT_ROLES = ['departure', 'transit', 'arrival'] as const;
export type AirportRole = (typeof AIRPORT_ROLES)[number];

export const AIRPORT_TRANSPORT_KINDS = [
  'metro',
  'rail',
  'bus',
  'shuttle',
  'taxi',
  'other',
] as const;
export type AirportTransportKind = (typeof AIRPORT_TRANSPORT_KINDS)[number];

export const AIRPORT_TRANSIT_STATUSES = ['airside_ok', 'visa_required', 'conditional'] as const;
export type AirportTransitStatus = (typeof AIRPORT_TRANSIT_STATUSES)[number];

/** Admin text limits per language (keep 5 cards inside the 64 KB offline pack). */
export const AIRPORT_LIMITS = {
  name: 120,
  city: 80,
  terminals: 1500,
  cityNote: 400,
  transportTitle: 120,
  transportText: 600,
  conditions: 600,
  adminNote: 500,
  reviewNote: 500,
} as const;
export const MAX_AIRPORT_TRANSPORT = 12;
/** Transport rows per card on the trip page and in the offline pack. */
export const COMPACT_TRANSPORT_ROWS = 3;
export const PACK_TRANSPORT_ROWS = 6;
export const MAX_TRANSIT_AIRPORTS = 2;
/** Departure + 2 transits + 2 arrival airports (owner answer 1). */
export const MAX_TRIP_AIRPORTS = 5;
/** Verifier of seeded rows / unverified transit rules (never shown to users). */
export const AIRPORT_SEED_VERIFIER = GUIDE_SEED_VERIFIER;

const DRAFT_RE = /\bDRAFT\b/;

// ---------- City → airports ----------

/** City code → airport codes (sorted as given), built from airport rows. */
export function cityAirportsOf(
  rows: readonly { code: string; cityCode: string }[],
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.cityCode] ??= []).push(r.code);
  return out;
}

/** Country code → airport codes (sorted as given); rows without a country are skipped. */
export function countryAirportsOf(
  rows: readonly { code: string; countryCode?: string | null }[],
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const r of rows) if (r.countryCode) (out[r.countryCode] ??= []).push(r.code);
  return out;
}

/** Seeded city map (BAK → [GYD], IST → [IST, SAW], …); the DB rows win at run time. */
export const CITY_AIRPORTS: Readonly<Record<string, string[]>> = cityAirportsOf(AIRPORT_SEED);
/** Seeded country map (ES → [BCN, MAD, AGP, …]); the DB rows win at run time. */
export const COUNTRY_AIRPORTS: Readonly<Record<string, string[]>> = countryAirportsOf(AIRPORT_SEED);

/**
 * Main arrival city of a destination country: the search map (`DESTINATION_AIRPORTS`) first,
 * else the guide map (capital or main airport city of every European country).
 */
export function mainArrivalCity(destinationCode: string): string | null {
  const cc = destinationCode.toUpperCase();
  return DESTINATION_AIRPORTS[cc] ?? GUIDE_MAIN_CITY[cc] ?? null;
}

/** An IATA code typed as home airport / origin (city or airport) → one airport code. */
export function departureAirportOf(
  origin: string,
  cityAirports: Readonly<Record<string, readonly string[]>> = CITY_AIRPORTS,
  isAirport: (code: string) => boolean = (c) =>
    Object.values(cityAirports).some((l) => l.includes(c)),
): string {
  const code = origin.trim().toUpperCase();
  if (isAirport(code)) return code;
  return cityAirports[code]?.[0] ?? code;
}

/** Airports of a destination country's main arrival city (empty when unknown). */
export function arrivalAirportsOf(
  destinationCode: string,
  cityAirports: Readonly<Record<string, readonly string[]>> = CITY_AIRPORTS,
): string[] {
  const city = mainArrivalCity(destinationCode);
  if (!city) return [];
  return [...(cityAirports[city] ?? [])];
}

/**
 * Airports the user may pick as the arrival: the main city's airports first, then every other
 * airport of the destination country (a trip to ES may land in Málaga).
 */
export function arrivalOptionsOf(
  destinationCode: string,
  cityAirports: Readonly<Record<string, readonly string[]>> = CITY_AIRPORTS,
  countryAirports: Readonly<Record<string, readonly string[]>> = COUNTRY_AIRPORTS,
): string[] {
  const main = arrivalAirportsOf(destinationCode, cityAirports);
  const rest = (countryAirports[destinationCode.toUpperCase()] ?? []).filter(
    (c) => !main.includes(c),
  );
  return [...main, ...rest];
}

export interface TripAirportsInput {
  originAirport: string;
  destinationCode: string;
  arrivalAirport: string | null;
  transitAirports: readonly string[];
}

/**
 * Airports of a trip in journey order: departure, transits (user order), arrival(s). The
 * arrival is the picked airport (any airport of the destination country), else every airport
 * of the destination's main city. Duplicates are removed (first role wins); the return leg is
 * not repeated.
 */
export function tripAirports(
  t: TripAirportsInput,
  cityAirports: Readonly<Record<string, readonly string[]>> = CITY_AIRPORTS,
  countryAirports: Readonly<Record<string, readonly string[]>> = COUNTRY_AIRPORTS,
): { code: string; role: AirportRole }[] {
  const out: { code: string; role: AirportRole }[] = [];
  const add = (code: string, role: AirportRole) => {
    if (IATA_CODE.test(code) && !out.some((a) => a.code === code)) out.push({ code, role });
  };
  add(departureAirportOf(t.originAirport, cityAirports), 'departure');
  for (const c of t.transitAirports.slice(0, MAX_TRANSIT_AIRPORTS)) add(c, 'transit');
  const options = arrivalOptionsOf(t.destinationCode, cityAirports, countryAirports);
  if (t.arrivalAirport && options.includes(t.arrivalAirport)) add(t.arrivalAirport, 'arrival');
  else for (const c of arrivalAirportsOf(t.destinationCode, cityAirports)) add(c, 'arrival');
  return out;
}

export type TripAirportsError = 'transit_invalid' | 'arrival_invalid';

/**
 * Checks the user's picks: 0–2 distinct known transit airports that are neither the departure
 * nor an arrival airport, and an arrival airport of the destination country (or null).
 */
export function validateTripAirports(
  input: {
    originAirport: string;
    destinationCode: string;
    arrivalAirport: unknown;
    transitAirports: unknown;
  },
  known: readonly { code: string; cityCode: string; countryCode?: string | null }[],
):
  | { ok: true; data: { arrivalAirport: string | null; transitAirports: string[] } }
  | {
      ok: false;
      errors: Partial<Record<'arrivalAirport' | 'transitAirports', TripAirportsError>>;
    } {
  const errors: Partial<Record<'arrivalAirport' | 'transitAirports', TripAirportsError>> = {};
  const cityAirports = cityAirportsOf(known);
  const knownCodes = new Set(known.map((k) => k.code));
  const arrivals = arrivalAirportsOf(input.destinationCode, cityAirports);
  const options = arrivalOptionsOf(input.destinationCode, cityAirports, countryAirportsOf(known));
  const departure = departureAirportOf(input.originAirport, cityAirports, (c) => knownCodes.has(c));

  let arrivalAirport: string | null = null;
  const a = input.arrivalAirport;
  if (a != null && a !== '') {
    const code = typeof a === 'string' ? a.trim().toUpperCase() : '';
    if (!options.includes(code)) errors.arrivalAirport = 'arrival_invalid';
    else arrivalAirport = code;
  }

  let transitAirports: string[] = [];
  const raw = input.transitAirports ?? [];
  if (!Array.isArray(raw) || raw.length > MAX_TRANSIT_AIRPORTS) {
    errors.transitAirports = 'transit_invalid';
  } else {
    const codes = raw
      .map((c) => (typeof c === 'string' ? c.trim().toUpperCase() : ''))
      .filter(Boolean);
    const bad = codes.some(
      (c, i) =>
        !IATA_CODE.test(c) ||
        !knownCodes.has(c) ||
        c === departure ||
        // A picked arrival (BAK → MAD → AGP) frees the main city's airports for a change.
        (arrivalAirport ? c === arrivalAirport : arrivals.includes(c)) ||
        codes.indexOf(c) !== i,
    );
    if (bad || codes.length !== raw.length) errors.transitAirports = 'transit_invalid';
    else transitAirports = codes;
  }
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, data: { arrivalAirport, transitAirports } };
}

// ---------- Admin input ----------

const optionalUrl = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isValidSourceUrl(v), 'url');

/** Source URLs may stay empty while drafting; publishing requires them. */
const draftSource = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v ?? '')
  .refine((v) => v === '' || isValidSourceUrl(v), 'sourceUrl');

const iata = (msg: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => IATA_CODE.test(v), msg);

/** Major units as typed ("12,50") → minor units; empty → null. */
const optionalMinor = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v, ctx) => {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      ctx.addIssue({ code: 'custom', message: 'price' });
      return z.NEVER;
    }
    return Math.round(n * 100);
  });

const optionalInt = (max: number) =>
  z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v, ctx) => {
      if (v == null || v === '') return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > max) {
        ctx.addIssue({ code: 'custom', message: 'number' });
        return z.NEVER;
      }
      return n;
    });

export const airportTransportInputSchema = z.object({
  kind: z.enum(AIRPORT_TRANSPORT_KINDS).catch('other'),
  title: localizedDraft(AIRPORT_LIMITS.transportTitle),
  text: localizedDraft(AIRPORT_LIMITS.transportText),
  priceMin: optionalMinor,
  priceMax: optionalMinor,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .nullish()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[A-Z]{3}$/.test(v), 'currency'),
  durationMin: optionalInt(600),
  officialUrl: optionalUrl,
  sourceUrl: draftSource,
});
export type AirportTransportInput = z.output<typeof airportTransportInputSchema>;

/** Admin save of an airport working copy (drafts may have empty languages). */
export const airportInputSchema = z.object({
  cityCode: iata('cityCode'),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => /^[A-Z]{2}$/.test(v), 'countryCode'),
  timeZone: z
    .string()
    .trim()
    .refine((v) => /^(UTC|[A-Za-z]+(\/[A-Za-z0-9_+-]+)+)$/.test(v), 'timeZone'),
  name: localizedDraft(AIRPORT_LIMITS.name),
  city: localizedDraft(AIRPORT_LIMITS.city),
  terminals: localizedDraft(AIRPORT_LIMITS.terminals),
  cityNote: localizedDraft(AIRPORT_LIMITS.cityNote),
  officialUrl: optionalUrl,
  sourceUrl: draftSource,
  adminNote: z
    .string()
    .trim()
    .max(AIRPORT_LIMITS.adminNote, 'tooLong')
    .nullish()
    .transform((v) => v || null),
  transport: z.array(airportTransportInputSchema).max(MAX_AIRPORT_TRANSPORT, 'tooMany').default([]),
});
export type AirportInput = z.output<typeof airportInputSchema>;

/** A new airport: the code is fixed once created. */
export const airportCreateSchema = airportInputSchema.extend({ code: iata('code') });
export type AirportCreateInput = z.output<typeof airportCreateSchema>;

export const airportTransitRuleInputSchema = z.object({
  passportCountryCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => /^[A-Z]{2}$/.test(v), 'passportCountryCode'),
  status: z.enum(AIRPORT_TRANSIT_STATUSES, { error: 'status' }),
  conditions: localizedDraft(AIRPORT_LIMITS.conditions),
  maxHours: optionalInt(240),
  sourceUrl: z.string().trim().refine(isValidSourceUrl, 'sourceUrl'),
  reviewNote: z
    .string()
    .trim()
    .max(AIRPORT_LIMITS.reviewNote, 'tooLong')
    .nullish()
    .transform((v) => v || null),
});
export type AirportTransitRuleInput = z.output<typeof airportTransitRuleInputSchema>;

// ---------- Publishing ----------

export type AirportPublishProblem =
  | { code: 'missingLanguage'; field: string; locale: (typeof CONTENT_LOCALES)[number] }
  | { code: 'draftMarker'; field: string }
  | { code: 'missingSource'; field: string }
  | { code: 'sourceRefused'; field: string }
  | { code: 'sourceNotAllowed'; field: string }
  | { code: 'priceRange'; field: string }
  | { code: 'priceCurrency'; field: string }
  | { code: 'routeCheck' };

/** What `canPublishAirport` reads (DB row shape, JSON fields unknown). */
export interface AirportRecord {
  code: string;
  cityCode: string;
  countryCode: string;
  timeZone: string;
  name: unknown;
  city: unknown;
  terminals: unknown;
  cityNote: unknown;
  officialUrl: string | null;
  sourceUrl: string;
  routeCheck: 'needed' | 'confirmed' | null;
  transport: {
    order: number;
    kind: string;
    title: unknown;
    text: unknown;
    priceMin: number | null;
    priceMax: number | null;
    currency: string | null;
    durationMin: number | null;
    officialUrl: string | null;
    sourceUrl: string;
  }[];
  transitRules: {
    passportCountryCode: string;
    status: AirportTransitStatus;
    conditions: unknown;
    maxHours: number | null;
    sourceUrl: string;
    verifiedBy: string;
  }[];
}

const str = (raw: unknown, l: string) => {
  if (!raw || typeof raw !== 'object') return '';
  const v = (raw as Record<string, unknown>)[l];
  return typeof v === 'string' ? v.trim() : '';
};

/** A transit rule users may see: verified by an admin, with an https source. */
export function isVerifiedTransitRule(r: {
  verifiedBy?: string | null;
  sourceUrl?: string | null;
}) {
  const by = (r.verifiedBy ?? '').trim();
  return !!by && by !== AIRPORT_SEED_VERIFIER && !!r.sourceUrl && isValidSourceUrl(r.sourceUrl);
}

/** Why an airport cannot be published yet (empty list = may be published). */
export function canPublishAirport(
  a: AirportRecord,
  hosts: readonly GuideSourceHostEntry[] = [],
): AirportPublishProblem[] {
  const problems: AirportPublishProblem[] = [];
  if (a.routeCheck === 'needed') problems.push({ code: 'routeCheck' });
  const text = (field: string, value: unknown, optional = false) => {
    const missing = missingLanguages(value);
    if (!(optional && missing.length === CONTENT_LOCALES.length))
      for (const locale of missing) problems.push({ code: 'missingLanguage', field, locale });
    if (CONTENT_LOCALES.some((l) => DRAFT_RE.test(str(value, l))))
      problems.push({ code: 'draftMarker', field });
  };
  const source = (field: string, url: string | null, required: boolean) => {
    if (!url) {
      if (required) problems.push({ code: 'missingSource', field });
      return;
    }
    if (!url.startsWith('https://') || isRefusedGuideSource(url))
      problems.push({ code: 'sourceRefused', field });
    else if (!isAllowedGuideSource(url, hosts).ok)
      problems.push({ code: 'sourceNotAllowed', field });
  };
  text('name', a.name);
  text('city', a.city);
  text('terminals', a.terminals, true);
  text('cityNote', a.cityNote, true);
  source('sourceUrl', a.sourceUrl, true);
  if (
    a.officialUrl &&
    (!a.officialUrl.startsWith('https://') || isRefusedGuideSource(a.officialUrl))
  )
    problems.push({ code: 'sourceRefused', field: 'officialUrl' });
  a.transport.forEach((t, i) => {
    const f = `transport.${i}`;
    text(`${f}.title`, t.title);
    text(`${f}.text`, t.text);
    source(`${f}.sourceUrl`, t.sourceUrl || null, true);
    if (
      t.officialUrl &&
      (!t.officialUrl.startsWith('https://') || isRefusedGuideSource(t.officialUrl))
    )
      problems.push({ code: 'sourceRefused', field: `${f}.officialUrl` });
    if (t.priceMin !== null && t.priceMax !== null && t.priceMin > t.priceMax)
      problems.push({ code: 'priceRange', field: f });
    if ((t.priceMin !== null || t.priceMax !== null) && !t.currency)
      problems.push({ code: 'priceCurrency', field: f });
  });
  a.transitRules.filter(isVerifiedTransitRule).forEach((r) => {
    const f = `transit.${r.passportCountryCode}`;
    text(`${f}.conditions`, r.conditions, true);
    source(`${f}.sourceUrl`, r.sourceUrl, true);
  });
  return problems;
}

// ---------- Snapshot (what users see) ----------

const localized = z.record(z.enum(CONTENT_LOCALES), z.string());
const httpsUrl = z.string().regex(/^https:\/\/\S+$/);

export const airportSnapshotSchema = z
  .object({
    version: z.literal(1),
    code: z.string().regex(IATA_CODE),
    cityCode: z.string().regex(IATA_CODE),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    timeZone: z.string(),
    name: localized,
    city: localized.nullable(),
    terminals: localized.nullable(),
    cityNote: localized.nullable(),
    officialUrl: httpsUrl.nullable(),
    transport: z.array(
      z
        .object({
          kind: z.enum(AIRPORT_TRANSPORT_KINDS),
          title: localized,
          text: localized.nullable(),
          priceMin: z.number().int().nullable(),
          priceMax: z.number().int().nullable(),
          currency: z.string().nullable(),
          durationMin: z.number().int().nullable(),
          officialUrl: httpsUrl.nullable(),
          sourceUrl: httpsUrl,
        })
        .strict(),
    ),
    transitRules: z.array(
      z
        .object({
          passportCountryCode: z.string().regex(/^[A-Z]{2}$/),
          status: z.enum(AIRPORT_TRANSIT_STATUSES),
          conditions: localized.nullable(),
          maxHours: z.number().int().nullable(),
          sourceUrl: httpsUrl,
        })
        .strict(),
    ),
  })
  .strict();
export type AirportSnapshot = z.infer<typeof airportSnapshotSchema>;

const loc = (raw: unknown): LocalizedText => {
  const out: LocalizedText = {};
  for (const l of CONTENT_LOCALES) {
    const v = str(raw, l);
    if (v) out[l] = v;
  }
  return out;
};
const locOrNull = (raw: unknown) => {
  const v = loc(raw);
  return Object.keys(v).length ? v : null;
};

/** The published snapshot: no verification dates, verifier names or admin notes. */
export function buildAirportSnapshot(a: AirportRecord): AirportSnapshot {
  return airportSnapshotSchema.parse({
    version: 1,
    code: a.code,
    cityCode: a.cityCode,
    countryCode: a.countryCode,
    timeZone: a.timeZone,
    name: loc(a.name),
    city: locOrNull(a.city),
    terminals: locOrNull(a.terminals),
    cityNote: locOrNull(a.cityNote),
    officialUrl: a.officialUrl,
    transport: [...a.transport]
      .sort((x, y) => x.order - y.order)
      .map((t) => ({
        kind: (AIRPORT_TRANSPORT_KINDS as readonly string[]).includes(t.kind) ? t.kind : 'other',
        title: loc(t.title),
        text: locOrNull(t.text),
        priceMin: t.priceMin,
        priceMax: t.priceMax,
        currency: t.currency,
        durationMin: t.durationMin,
        officialUrl: t.officialUrl,
        sourceUrl: t.sourceUrl,
      })),
    transitRules: a.transitRules.filter(isVerifiedTransitRule).map((r) => ({
      passportCountryCode: r.passportCountryCode,
      status: r.status,
      conditions: locOrNull(r.conditions),
      maxHours: r.maxHours,
      sourceUrl: r.sourceUrl,
    })),
  });
}

/** A stored snapshot, or null when it does not match the schema (never shown then). */
export function parseAirportSnapshot(raw: unknown): AirportSnapshot | null {
  const r = airportSnapshotSchema.safeParse(raw);
  return r.success ? r.data : null;
}

// ---------- Views ----------

export type TransitLine =
  | { kind: 'unknown' }
  | {
      kind: AirportTransitStatus;
      conditions: string | null;
      maxHours: number | null;
      sourceUrl: string;
    };

/**
 * The transit line for a passport. `unknown` ("check the official site") unless the rule is a
 * verified one with an https source. Never "not required" without a verified rule.
 */
export function transitLine(
  rule: {
    status: string;
    conditions: unknown;
    maxHours?: number | null;
    sourceUrl: string | null;
    verifiedBy?: string | null;
  } | null,
  locale: string,
): TransitLine {
  if (!rule) return { kind: 'unknown' };
  if ('verifiedBy' in rule && !isVerifiedTransitRule(rule)) return { kind: 'unknown' };
  if (!rule.sourceUrl || !isValidSourceUrl(rule.sourceUrl)) return { kind: 'unknown' };
  if (!(AIRPORT_TRANSIT_STATUSES as readonly string[]).includes(rule.status))
    return { kind: 'unknown' };
  return {
    kind: rule.status as AirportTransitStatus,
    conditions: pickLocalized(rule.conditions, locale),
    maxHours: rule.maxHours ?? null,
    sourceUrl: rule.sourceUrl,
  };
}

export interface ApproxPrice {
  min: number;
  max: number;
  currency: string;
  approx: true;
  /** Same range in the user's currency, when a rate exists and the currency differs. */
  approxUser?: { min: number; max: number; currency: string };
}

/** Price range of a transport row (minor units), always approximate; null without a price. */
export function approxPrice(
  row: { priceMin: number | null; priceMax: number | null; currency: string | null },
  userCurrency?: string | null,
  rates?: Pick<RateTable, 'aznPer'> | null,
): ApproxPrice | null {
  if (!row.currency || (row.priceMin === null && row.priceMax === null)) return null;
  const min = row.priceMin ?? row.priceMax ?? 0;
  const max = row.priceMax ?? row.priceMin ?? 0;
  const out: ApproxPrice = { min, max, currency: row.currency, approx: true };
  if (userCurrency && rates && userCurrency !== row.currency) {
    const a = convertCents(min, row.currency, userCurrency, rates);
    const b = convertCents(max, row.currency, userCurrency, rates);
    if (a !== null && b !== null) out.approxUser = { min: a, max: b, currency: userCurrency };
  }
  return out;
}

export interface AirportTransportView {
  kind: AirportTransportKind;
  title: string;
  text: string | null;
  price: (ApproxPrice & { text: string; userText: string | null }) | null;
  durationMin: number | null;
  officialUrl: string | null;
  sourceUrl: string;
}

export interface AirportCardView {
  code: string;
  role: AirportRole | null;
  name: string;
  city: string | null;
  countryCode: string;
  terminals: string | null;
  cityNote: string | null;
  officialUrl: string | null;
  transport: AirportTransportView[];
  /** All rows of the airport (the card may show fewer: "+{n} variant"). */
  transportTotal: number;
  transit: TransitLine;
}

export interface AirportCardOptions {
  locale: string;
  passportCountry: string;
  role?: AirportRole | null;
  userCurrency?: string | null;
  rates?: Pick<RateTable, 'aznPer'> | null;
  /** Row cap (compact cards: cheapest first, rows without a price last); default all, admin order. */
  maxTransport?: number;
  /** "50–80 TRY" in the reader's language. */
  formatRange: (min: number, max: number, currency: string) => string;
}

/** Localized card of a published airport (the same shape in the trip API, airport API and pack). */
export function airportCard(s: AirportSnapshot, o: AirportCardOptions): AirportCardView {
  const pick = (v: unknown) => pickLocalized(v, o.locale);
  const rows = s.transport.map((t, i) => ({ t, i }));
  const capped =
    o.maxTransport === undefined
      ? rows
      : [...rows]
          .sort((x, y) => {
            const px = x.t.priceMin ?? x.t.priceMax;
            const py = y.t.priceMin ?? y.t.priceMax;
            if (px === null && py === null) return x.i - y.i;
            if (px === null) return 1;
            if (py === null) return -1;
            return px - py || x.i - y.i;
          })
          .slice(0, o.maxTransport);
  const rule = s.transitRules.find((r) => r.passportCountryCode === o.passportCountry) ?? null;
  return {
    code: s.code,
    role: o.role ?? null,
    name: pick(s.name) ?? s.code,
    city: pick(s.city),
    countryCode: s.countryCode,
    terminals: pick(s.terminals),
    cityNote: pick(s.cityNote),
    officialUrl: s.officialUrl,
    transport: capped.map(({ t }) => {
      const p = approxPrice(t, o.userCurrency, o.rates);
      return {
        kind: t.kind,
        title: pick(t.title) ?? '',
        text: pick(t.text),
        price: p
          ? {
              ...p,
              text: o.formatRange(p.min, p.max, p.currency),
              userText: p.approxUser
                ? o.formatRange(p.approxUser.min, p.approxUser.max, p.approxUser.currency)
                : null,
            }
          : null,
        durationMin: t.durationMin,
        officialUrl: t.officialUrl,
        sourceUrl: t.sourceUrl,
      };
    }),
    transportTotal: s.transport.length,
    transit: transitLine(rule, o.locale),
  };
}

/** Truncates a card's texts to the admin limits (pack safety; the admin form enforces them). */
export function clampCard(c: AirportCardView): AirportCardView {
  const cut = (v: string | null, n: number) => (v && v.length > n ? v.slice(0, n) : v);
  return {
    ...c,
    name: cut(c.name, AIRPORT_LIMITS.name) ?? c.code,
    city: cut(c.city, AIRPORT_LIMITS.city),
    terminals: cut(c.terminals, AIRPORT_LIMITS.terminals),
    cityNote: cut(c.cityNote, AIRPORT_LIMITS.cityNote),
    transport: c.transport.slice(0, PACK_TRANSPORT_ROWS).map((t) => ({
      ...t,
      title: cut(t.title, AIRPORT_LIMITS.transportTitle) ?? '',
      text: cut(t.text, AIRPORT_LIMITS.transportText),
    })),
    transit:
      c.transit.kind === 'unknown'
        ? c.transit
        : { ...c.transit, conditions: cut(c.transit.conditions, AIRPORT_LIMITS.conditions) },
  };
}
