import 'server-only';
import {
  COMPACT_TRANSPORT_ROWS,
  airportCard,
  arrivalOptionsOf,
  cityAirportsOf,
  countryAirportsOf,
  departureAirportOf,
  pickLocalized,
  transitLineFrom,
  tripAirports,
  validateTripAirports,
  type AirportCardView,
  type AirportRole,
  type AirportSnapshot,
  type TransitLine,
} from '@travelapp/core';
import { airportRepo, getPrisma } from '@travelapp/db';
import { format, formatNumber, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { currentRates, displayCurrency } from '@/lib/currency';
import { airportTransit, transitEnabled } from '@/lib/transit';

/** "50–80 TRY" (one value when equal), amounts in minor units. */
export function formatPriceRange(locale: Locale, min: number, max: number, currency: string) {
  const n = (c: number) =>
    formatNumber(locale, c / 100, { maximumFractionDigits: Number.isInteger(c / 100) ? 0 : 2 });
  return min === max ? `${n(min)} ${currency}` : `${n(min)}–${n(max)} ${currency}`;
}

export interface CardContext {
  locale: Locale;
  passportCountry: string;
  userCurrency?: string | null;
}

async function cardOptions(c: CardContext) {
  const rates = c.userCurrency ? await currentRates() : null;
  return {
    locale: c.locale,
    passportCountry: c.passportCountry,
    userCurrency: c.userCurrency ? displayCurrency(c.userCurrency) : null,
    rates,
    formatRange: (a: number, b: number, cur: string) => formatPriceRange(c.locale, a, b, cur),
  };
}

export interface TripAirportsView {
  cards: AirportCardView[];
  /** No transit picked yet and at least one published airport could be one. */
  transitPickable: boolean;
  /** Two or more arrival airports shown because none is picked ("Hansı hava limanına…"). */
  arrivalChoice: boolean;
  /**
   * Published arrival choices: the main city's airports first, then the rest of the destination
   * country (the app's arrival picker; shown when 2+).
   */
  arrivalOptions: string[];
  /** Loading failed (the rest of the trip page still shows). */
  error: boolean;
}

/** The card's transit line from the Tranzit engine (published rules only; else unknown). */
export async function transitLineOf(
  code: string,
  passport: string,
  locale: Locale,
): Promise<TransitLine> {
  if (!transitEnabled()) return { kind: 'unknown' };
  try {
    const r = await airportTransit(code, passport);
    const t = getMessages(locale).transit.verdict;
    return transitLineFrom(r, locale, (eta) => format(t.eta_required, { eta }));
  } catch (e) {
    console.warn('[airports] transit line failed:', e instanceof Error ? e.message : e);
    return { kind: 'unknown' };
  }
}

/** Published airport cards for a trip, in journey order (drafts simply left out). */
export async function tripAirportCards(
  trip: {
    originAirport: string;
    destinationCode: string;
    arrivalAirport: string | null;
    transitAirports: string[];
  },
  c: CardContext,
  opts: { maxTransport?: number } = { maxTransport: COMPACT_TRANSPORT_ROWS },
): Promise<TripAirportsView> {
  try {
    const db = getPrisma();
    const [rows, published] = await Promise.all([
      airportRepo.airportCodes(db),
      airportRepo.publishedAirportList(db),
    ]);
    const cityAirports = cityAirportsOf(rows);
    const countryAirports = countryAirportsOf(rows);
    const list = tripAirports(trip, cityAirports, countryAirports);
    const byCode = new Map(published.map((s) => [s.code, s]));
    const o = await cardOptions(c);
    const lines = new Map<string, TransitLine>();
    await Promise.all(
      list
        .filter((x) => x.role === 'transit' && byCode.has(x.code))
        .map(async (x) =>
          lines.set(x.code, await transitLineOf(x.code, c.passportCountry, c.locale)),
        ),
    );
    const cards = list.flatMap(({ code, role }) => {
      const s = byCode.get(code);
      return s
        ? [
            airportCard(s, {
              ...o,
              role,
              maxTransport: opts.maxTransport,
              transit: lines.get(code),
            }),
          ]
        : [];
    });
    const used = new Set(list.map((a) => a.code));
    const transitPickable =
      trip.transitAirports.length === 0 && published.some((s) => !used.has(s.code));
    const arrivals = cards.filter((x) => x.role === 'arrival');
    return {
      cards,
      transitPickable,
      arrivalChoice: !trip.arrivalAirport && arrivals.length > 1,
      arrivalOptions: arrivalOptionsOf(trip.destinationCode, cityAirports, countryAirports).filter(
        (x) => byCode.has(x),
      ),
      error: false,
    };
  } catch (e) {
    console.warn('[airports] trip cards failed:', e instanceof Error ? e.message : e);
    return {
      cards: [],
      transitPickable: false,
      arrivalChoice: false,
      arrivalOptions: [],
      error: true,
    };
  }
}

/** One published airport as a full card (airport page / API), or null when not published. */
export async function airportPage(code: string, c: CardContext) {
  const s = await airportRepo.publishedAirport(getPrisma(), code);
  if (!s) return null;
  const transit = await transitLineOf(s.code, c.passportCountry, c.locale);
  return { snapshot: s, card: airportCard(s, { ...(await cardOptions(c)), transit }) };
}

export interface PickableAirport {
  code: string;
  cityCode: string;
  countryCode: string;
  countryName: string;
  name: string;
  city: string;
}

function pickable(s: AirportSnapshot, locale: Locale): PickableAirport {
  return {
    code: s.code,
    cityCode: s.cityCode,
    countryCode: s.countryCode,
    countryName: regionName(locale, s.countryCode),
    name: pickLocalized(s.name, locale) ?? s.code,
    city: pickLocalized(s.city, locale) ?? s.cityCode,
  };
}

/** Published airports for the trip form / mobile picker, sorted by country then city. */
export async function pickableAirports(locale: Locale): Promise<PickableAirport[]> {
  const list = await airportRepo.publishedAirportList(getPrisma()).catch(() => []);
  return list
    .map((s) => pickable(s, locale))
    .sort(
      (a, b) =>
        a.countryName.localeCompare(b.countryName, locale) ||
        a.city.localeCompare(b.city, locale) ||
        a.code.localeCompare(b.code),
    );
}

/**
 * Published arrival choices per destination country (trip form arrival picker): the main city's
 * airports first, then every other airport of the country.
 */
export async function destinationArrivalAirports(
  destinations: readonly string[],
): Promise<Record<string, string[]>> {
  const db = getPrisma();
  const [rows, published] = await Promise.all([
    airportRepo.airportCodes(db).catch(() => []),
    airportRepo.publishedAirportList(db).catch(() => []),
  ]);
  const cityAirports = cityAirportsOf(rows);
  const countryAirports = countryAirportsOf(rows);
  const live = new Set(published.map((s) => s.code));
  const out: Record<string, string[]> = {};
  for (const d of destinations) {
    const codes = arrivalOptionsOf(d, cityAirports, countryAirports).filter((c) => live.has(c));
    if (codes.length) out[d] = codes;
  }
  return out;
}

/** The departure airport a trip origin maps to (BAK → GYD). */
export async function departureOf(origin: string) {
  const rows = await airportRepo.airportCodes(getPrisma()).catch(() => []);
  const codes = new Set(rows.map((r) => r.code));
  return departureAirportOf(origin, cityAirportsOf(rows), (c) => codes.has(c));
}

export type AirportFieldErrors = Partial<Record<'arrivalAirport' | 'transitAirports', string>>;

/** Validates the user's picks against the airports we know (400 `transitAirports` otherwise). */
export async function parseTripAirports(input: {
  originAirport: string;
  destinationCode: string;
  arrivalAirport: unknown;
  transitAirports: unknown;
}) {
  const known = await airportRepo.airportCodes(getPrisma());
  return validateTripAirports(input, known);
}

/** `{ error, errors, fields, message }` for a refused pick (localized message). */
export function airportErrorJson(locale: Locale, errors: AirportFieldErrors) {
  const t = getMessages(locale).trips.form.errors as Record<string, string>;
  const fields = Object.keys(errors);
  const first = Object.values(errors)[0] ?? 'invalid';
  return { error: 'invalid', errors, fields, message: t[first] ?? t.invalid };
}

/** Role word for screen readers and chips. */
export function roleLabel(locale: Locale, role: AirportRole) {
  return getMessages(locale).airportGuide.role[role];
}

/** "Tranzit (Azərbaycan pasportu)" in the reader's language. */
export function transitTitle(locale: Locale, passportCountry: string) {
  return format(getMessages(locale).airportGuide.transit.title, {
    passport: regionName(locale, passportCountry),
  });
}
