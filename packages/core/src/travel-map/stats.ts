import { COUNTRY_CONTINENT } from './continents';
import {
  CONTINENTS,
  type Continent,
  type MapVisaRule,
  type TravelMapOptions,
  type VisitedEntry,
} from './types';

/**
 * "Səyahət xəritəm" (spec docs/specs/2026-12-31-travel-map.md): stats computed on read from the
 * user's rows and the passport's visa rules; nothing derived is stored.
 */

export const MAX_DAYS = 3650;
export const NEXT_VISA_FREE = 5;
export const CARD_NAME_LIMIT = 12;
/** Picker batch size limit (PUT /travel-map/countries). */
export const MAX_BATCH = 250;

export const DEFAULT_MAP_OPTIONS: TravelMapOptions = {
  days: true,
  visaFree: true,
  names: false,
  name: false,
};

export const continentOf = (code: string): Continent | null => COUNTRY_CONTINENT[code] ?? null;

/** A whole number of days 1–3 650. */
export function validateDays(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_DAYS;
}

/** Card / public-page options from user input; null when malformed. Missing keys keep `base`. */
export function parseMapOptions(
  value: unknown,
  base: TravelMapOptions = DEFAULT_MAP_OPTIONS,
): TravelMapOptions | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const out = { ...base };
  for (const key of Object.keys(v)) {
    if (!(key in DEFAULT_MAP_OPTIONS)) return null;
    const b = v[key];
    if (typeof b !== 'boolean') return null;
    out[key as keyof TravelMapOptions] = b;
  }
  return out;
}

/** Stored options (JSON column): anything unexpected falls back to the defaults. */
export function storedMapOptions(value: unknown): TravelMapOptions {
  return parseMapOptions(value) ?? { ...DEFAULT_MAP_OPTIONS };
}

export interface SeenOf {
  seen: number;
  total: number;
}

export interface TravelMapStats {
  countries: number;
  days: number;
  /** Marked countries without a day count. */
  daysMissing: number;
  /** null without a passport. */
  visaFree: SeenOf | null;
  /** Visa on arrival + e-visa + ETA (the smaller second line); null without a passport. */
  easyEntry: SeenOf | null;
  regions: ({ region: Continent } & SeenOf)[];
  /** Up to 5 visa-free countries not seen yet, in the home page's order. */
  nextVisaFree: string[];
  /** Marked codes, home country and unknown codes removed. */
  codes: string[];
}

const EASY = new Set(['visa_on_arrival', 'evisa', 'eta']);

export function travelMapStats(input: {
  visited: readonly VisitedEntry[];
  /** Rules of the primary passport in display order; empty without a passport. */
  rules: readonly MapVisaRule[];
  /** Primary passport country, or null. */
  passportCode: string | null;
  /** Codes of every country in our Country table. */
  countries: readonly string[];
}): TravelMapStats {
  const known = new Set(input.countries);
  const home = input.passportCode;
  const visited = input.visited.filter((v) => known.has(v.code) && v.code !== home);
  const seen = new Set(visited.map((v) => v.code));
  const withDays = visited.filter((v) => v.days !== null);
  const rules = input.rules.filter((r) => r.destinationCode !== home);
  const free = rules.filter((r) => r.type === 'visa_free');
  const easy = rules.filter((r) => EASY.has(r.type));
  const count = (list: readonly MapVisaRule[]) => ({
    seen: list.filter((r) => seen.has(r.destinationCode)).length,
    total: list.length,
  });
  const regions = CONTINENTS.map((region) => {
    const all = input.countries.filter((c) => c !== home && continentOf(c) === region);
    return { region, seen: all.filter((c) => seen.has(c)).length, total: all.length };
  }).filter((r) => r.total > 0);
  return {
    countries: visited.length,
    days: withDays.reduce((s, v) => s + (v.days ?? 0), 0),
    daysMissing: visited.length - withDays.length,
    visaFree: home ? count(free) : null,
    easyEntry: home ? count(easy) : null,
    regions,
    nextVisaFree: home
      ? free
          .filter((r) => !seen.has(r.destinationCode))
          .slice(0, NEXT_VISA_FREE)
          .map((r) => r.destinationCode)
      : [],
    codes: visited.map((v) => v.code),
  };
}

/** Inclusive length of a trip in days (`endDate − startDate + 1`; ISO dates). */
export function tripDays(trip: { startDate: string; endDate: string }): number {
  const ms = Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

export interface SuggestionTrip {
  id: string;
  destinationCode: string;
  startDate: string;
  endDate: string;
  /** null | added | dismissed */
  travelMapPrompt: string | null;
}

export interface TripSuggestion {
  tripId: string;
  code: string;
  startDate: string;
  days: number;
  /** add: country not on the map yet; extend: already marked → "Günləri artır? +N". */
  kind: 'add' | 'extend';
}

/**
 * Past trips the user has not answered yet (never automatic: the user taps "Əlavə et" or "Yox").
 * One per country, the latest trip first; the home country never.
 */
export function tripSuggestions(
  trips: readonly SuggestionTrip[],
  visitedCodes: ReadonlySet<string>,
  today: string,
  homeCode: string | null,
): TripSuggestion[] {
  const out: TripSuggestion[] = [];
  const done = new Set<string>();
  const sorted = [...trips].sort(
    (a, b) => b.endDate.localeCompare(a.endDate) || b.startDate.localeCompare(a.startDate),
  );
  for (const t of sorted) {
    if (t.endDate >= today || t.travelMapPrompt !== null) continue;
    if (t.destinationCode === homeCode || done.has(t.destinationCode)) continue;
    done.add(t.destinationCode);
    out.push({
      tripId: t.id,
      code: t.destinationCode,
      startDate: t.startDate,
      days: tripDays(t),
      kind: visitedCodes.has(t.destinationCode) ? 'extend' : 'add',
    });
  }
  return out;
}

/** What a public page or card may show: only opted-in fields (logo and count are always on). */
export interface PublicMapView {
  countries: number;
  codes: string[];
  days?: number;
  visaFree?: SeenOf & { passport: string };
  names?: string[];
  name?: string;
}

export function publicView(
  stats: Pick<TravelMapStats, 'countries' | 'codes' | 'days' | 'visaFree'>,
  options: TravelMapOptions,
  owner: { passportCode: string | null; displayName: string | null },
): PublicMapView {
  const view: PublicMapView = { countries: stats.countries, codes: [...stats.codes] };
  if (options.days && stats.days > 0) view.days = stats.days;
  if (options.visaFree && stats.visaFree && owner.passportCode)
    view.visaFree = { ...stats.visaFree, passport: owner.passportCode };
  if (options.names) view.names = [...stats.codes];
  const name = owner.displayName?.trim();
  if (options.name && name) view.name = name;
  return view;
}

export interface CardModel {
  countries: number;
  codes: string[];
  days?: number;
  visaFree?: SeenOf & { passport: string };
  /** Up to 12 localized names, then `more` = how many were cut. */
  names?: { shown: string[]; more: number };
  name?: string;
}

/** The card's content (the logo is a fixed element of the renderer, not part of the model). */
export function cardModel(
  view: PublicMapView,
  nameOf: (code: string) => string,
  locale = 'az',
): CardModel {
  const model: CardModel = { countries: view.countries, codes: view.codes };
  if (view.days !== undefined) model.days = view.days;
  if (view.visaFree) model.visaFree = view.visaFree;
  if (view.names) {
    const sorted = view.names.map(nameOf).sort((a, b) => a.localeCompare(b, locale));
    model.names = {
      shown: sorted.slice(0, CARD_NAME_LIMIT),
      more: Math.max(0, sorted.length - CARD_NAME_LIMIT),
    };
  }
  if (view.name) model.name = view.name;
  return model;
}
