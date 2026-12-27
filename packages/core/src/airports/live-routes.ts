/**
 * "Canlı marşrutlar (Google)": live public transport options and the drive (taxi) time between an
 * airport and its city centre, from the official Google Maps Platform Routes API
 * (`directions/v2:computeRoutes`). Never scraped. Results are fetched on demand, cached only
 * briefly (Redis, never Postgres) and shown with "Google Maps" attribution.
 */
import { pickLocalized } from '../checklist/checklist';
import type { Cache } from '../cache/cache';
import type { CounterStore } from '../cache/request-limit';
import { ProviderNotConfiguredError } from '../providers/errors';
import { stableUnit } from '../travel/providers';

export type LiveRouteDirection = 'to_city' | 'from_city';
export const LIVE_ROUTE_DIRECTIONS: readonly LiveRouteDirection[] = ['to_city', 'from_city'];
export type LiveVehicleKind = 'bus' | 'metro' | 'rail' | 'tram' | 'ferry' | 'other';

export interface LiveTransitLine {
  kind: LiveVehicleKind;
  /** Google's own vehicle word in the request language ("Bus", "Metro"), when given. */
  vehicleName: string | null;
  shortName: string | null;
  name: string | null;
  headsign: string | null;
  /** `#rrggbb` line colour when Google gives one. */
  color: string | null;
  textColor: string | null;
  agency: string | null;
  departureStop: string | null;
  arrivalStop: string | null;
  stopCount: number | null;
  /** Local times as Google formats them ("14:05"). */
  departureTime: string | null;
  arrivalTime: string | null;
}

export interface LiveFare {
  /** Exactly as Google formats it, else "{amount} {currency}". */
  text: string;
  amount: number | null;
  currency: string | null;
}

export interface LiveRouteOption {
  durationMin: number;
  durationText: string | null;
  distanceKm: number | null;
  walkMin: number;
  lines: LiveTransitLine[];
  fare: LiveFare | null;
}

export interface LiveDrive {
  durationMin: number;
  durationText: string | null;
  distanceKm: number | null;
  distanceText: string | null;
}

export interface LiveRoutesQuery {
  origin: string;
  destination: string;
  /** BCP-47 language for Google's texts (the user locale). */
  language: string;
}

export interface LiveRoutesResult {
  options: LiveRouteOption[];
  drive: LiveDrive | null;
}

export interface TransitRoutesProvider {
  readonly name: 'google' | 'mock';
  /** Requests to Google one lookup spends (cap accounting); 0 for the mock. */
  readonly requestsPerLookup: number;
  routes(q: LiveRoutesQuery): Promise<LiveRoutesResult>;
}

export const MAX_LIVE_OPTIONS = 3;
export const DEFAULT_ROUTES_CACHE_SECONDS = 3600;
export const MAX_ROUTES_CACHE_SECONDS = 86_400;
export const DEFAULT_ROUTES_DAILY_CAP = 500;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Text origin / destination for Google (English names, no coordinates): "{name} {IATA}" and the
 * English "{city} city centre". `from_city` swaps them. Null without a city.
 */
export function liveRouteEndpoints(
  s: { code: string; name: unknown; city: unknown },
  dir: LiveRouteDirection,
  centre: (city: string) => string,
): { origin: string; destination: string } | null {
  const code = s.code.toUpperCase();
  const name = clean(pickLocalized(s.name, 'en') ?? code);
  const city = pickLocalized(s.city, 'en');
  if (!city) return null;
  const airport = new RegExp(`\\b${code}\\b`).test(name) ? name : `${name} ${code}`;
  const town = clean(centre(clean(city)));
  return dir === 'to_city'
    ? { origin: airport, destination: town }
    : { origin: town, destination: airport };
}

// ---------- Mock ----------

const MOCK_LINES: ReadonlyArray<{
  kind: LiveVehicleKind;
  vehicle: string;
  short: string;
  name: string;
  color: string;
  stops: number;
}> = [
  { kind: 'bus', vehicle: 'Bus', short: 'H1', name: 'Airport Express', color: '#1e88e5', stops: 3 },
  { kind: 'metro', vehicle: 'Metro', short: 'M1', name: 'Red line', color: '#e53935', stops: 9 },
  { kind: 'rail', vehicle: 'Train', short: 'R2', name: 'Airport Rail', color: '#43a047', stops: 4 },
  { kind: 'bus', vehicle: 'Bus', short: '88', name: 'City bus', color: '#fb8c00', stops: 21 },
];

/** Deterministic, realistic-looking options so the block can be built and tested without a key. */
export class MockTransitRoutesProvider implements TransitRoutesProvider {
  readonly name = 'mock';
  readonly requestsPerLookup = 0;

  async routes(q: LiveRoutesQuery): Promise<LiveRoutesResult> {
    const seed = `${q.origin}|${q.destination}`;
    const u = stableUnit(seed);
    const fromAirport = /\b[A-Z]{3}\b/.test(q.origin);
    const airportStop = fromAirport ? q.origin : q.destination;
    const cityStop = fromAirport ? q.destination : q.origin;
    const clock = (min: number) => {
      const t = 8 * 60 + Math.round(u * 600) + min;
      return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    const options: LiveRouteOption[] = [0, 1, 2].map((i) => {
      const line = MOCK_LINES[(Math.floor(u * 4) + i) % MOCK_LINES.length] ?? MOCK_LINES[0];
      const ride = 25 + Math.round(stableUnit(`${seed}-${i}`) * 35) + i * 6;
      const walk = 3 + i * 2;
      const legs: LiveTransitLine[] = [
        {
          kind: line?.kind ?? 'bus',
          vehicleName: line?.vehicle ?? null,
          shortName: line?.short ?? null,
          name: line?.name ?? null,
          headsign: fromAirport ? 'City centre' : 'Airport',
          color: line?.color ?? null,
          textColor: '#ffffff',
          agency: 'Test transit (mock)',
          departureStop: fromAirport ? `${airportStop} — stop` : `${cityStop} — stop`,
          arrivalStop: fromAirport ? `${cityStop} — stop` : `${airportStop} — stop`,
          stopCount: line?.stops ?? null,
          departureTime: clock(i * 15 + walk),
          arrivalTime: clock(i * 15 + walk + ride),
        },
      ];
      const total = ride + walk;
      return {
        durationMin: total,
        durationText: `${total} min`,
        distanceKm: Math.round((18 + u * 20 + i * 2) * 10) / 10,
        walkMin: walk,
        lines: legs,
        fare:
          i === 2
            ? null
            : { text: `${(1.5 + i * 2.5).toFixed(2)} EUR`, amount: 1.5 + i * 2.5, currency: 'EUR' },
      };
    });
    const driveMin = 22 + Math.round(u * 25);
    const km = Math.round((20 + u * 18) * 10) / 10;
    return {
      options,
      drive: {
        durationMin: driveMin,
        durationText: `${driveMin} min`,
        distanceKm: km,
        distanceText: `${km} km`,
      },
    };
  }
}

// ---------- Google Routes API ----------

export const GOOGLE_ROUTES_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';

/** Only what the block shows (cost and payload stay small). */
export const TRANSIT_FIELD_MASK = [
  'routes.duration',
  'routes.distanceMeters',
  'routes.travelAdvisory.transitFare',
  'routes.localizedValues',
  'routes.legs.steps.travelMode',
  'routes.legs.steps.staticDuration',
  'routes.legs.steps.transitDetails',
].join(',');
export const DRIVE_FIELD_MASK = [
  'routes.duration',
  'routes.distanceMeters',
  'routes.localizedValues',
].join(',');

export interface RoutesRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export function buildRoutesRequest(
  mode: 'TRANSIT' | 'DRIVE',
  q: LiveRoutesQuery,
  apiKey: string,
  endpoint = GOOGLE_ROUTES_ENDPOINT,
): RoutesRequest {
  const body: Record<string, unknown> = {
    origin: { address: q.origin },
    destination: { address: q.destination },
    travelMode: mode,
    languageCode: q.language,
    units: 'METRIC',
  };
  if (mode === 'TRANSIT') body.computeAlternativeRoutes = true;
  else body.routingPreference = 'TRAFFIC_UNAWARE';
  return {
    url: endpoint,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': mode === 'TRANSIT' ? TRANSIT_FIELD_MASK : DRIVE_FIELD_MASK,
    },
    body,
  };
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const at = (v: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((cur, k) => obj(cur)?.[k], v);
const textOf = (v: unknown) => str(at(v, 'text'));

/** "1234s" → seconds (null when not a duration). */
export function parseDurationSeconds(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d+(?:\.\d+)?)s$/.exec(v.trim());
  return m ? Number(m[1]) : null;
}

const minutes = (v: unknown) => {
  const s = parseDurationSeconds(v);
  return s === null ? null : Math.max(1, Math.round(s / 60));
};
const km = (v: unknown) => (typeof v === 'number' && v >= 0 ? Math.round(v / 100) / 10 : null);

const VEHICLE: Record<string, LiveVehicleKind> = {
  BUS: 'bus',
  INTERCITY_BUS: 'bus',
  TROLLEYBUS: 'bus',
  SHARE_TAXI: 'bus',
  SUBWAY: 'metro',
  METRO_RAIL: 'metro',
  MONORAIL: 'metro',
  RAIL: 'rail',
  HEAVY_RAIL: 'rail',
  COMMUTER_TRAIN: 'rail',
  HIGH_SPEED_TRAIN: 'rail',
  LONG_DISTANCE_TRAIN: 'rail',
  TRAM: 'tram',
  CABLE_CAR: 'tram',
  FUNICULAR: 'tram',
  GONDOLA_LIFT: 'tram',
  FERRY: 'ferry',
};

/** Money `{ currencyCode, units, nanos }` → amount, or null. */
function moneyAmount(m: unknown): { amount: number; currency: string } | null {
  const currency = str(at(m, 'currencyCode'));
  if (!currency) return null;
  const units = Number(at(m, 'units') ?? 0);
  const nanos = Number(at(m, 'nanos') ?? 0);
  if (!Number.isFinite(units) || !Number.isFinite(nanos)) return null;
  return { amount: Math.round((units + nanos / 1e9) * 100) / 100, currency };
}

function mapLine(td: unknown): LiveTransitLine {
  const line = at(td, 'transitLine');
  const type = str(at(line, 'vehicle', 'type')) ?? '';
  return {
    kind: VEHICLE[type] ?? 'other',
    vehicleName: textOf(at(line, 'vehicle', 'name')),
    shortName: str(at(line, 'nameShort')),
    name: str(at(line, 'name')),
    headsign: str(at(td, 'headsign')),
    color: str(at(line, 'color')),
    textColor: str(at(line, 'textColor')),
    agency: str(at(arr(at(line, 'agencies'))[0], 'name')),
    departureStop: str(at(td, 'stopDetails', 'departureStop', 'name')),
    arrivalStop: str(at(td, 'stopDetails', 'arrivalStop', 'name')),
    stopCount: typeof at(td, 'stopCount') === 'number' ? (at(td, 'stopCount') as number) : null,
    departureTime: textOf(at(td, 'localizedValues', 'departureTime', 'time')),
    arrivalTime: textOf(at(td, 'localizedValues', 'arrivalTime', 'time')),
  };
}

/** computeRoutes (TRANSIT) JSON → up to 3 options that use at least one transit line. */
export function mapTransitResponse(json: unknown): LiveRouteOption[] {
  const out: LiveRouteOption[] = [];
  for (const r of arr(at(json, 'routes'))) {
    const steps = arr(at(r, 'legs')).flatMap((l) => arr(at(l, 'steps')));
    const lines = steps
      .filter((s) => at(s, 'travelMode') === 'TRANSIT' && obj(at(s, 'transitDetails')))
      .map((s) => mapLine(at(s, 'transitDetails')));
    const durationMin = minutes(at(r, 'duration'));
    if (!lines.length || durationMin === null) continue;
    const walkSec = steps
      .filter((s) => at(s, 'travelMode') === 'WALK')
      .reduce<number>((n, s) => n + (parseDurationSeconds(at(s, 'staticDuration')) ?? 0), 0);
    const money = moneyAmount(at(r, 'travelAdvisory', 'transitFare'));
    const fareText = textOf(at(r, 'localizedValues', 'transitFare'));
    out.push({
      durationMin,
      durationText: textOf(at(r, 'localizedValues', 'duration')),
      distanceKm: km(at(r, 'distanceMeters')),
      walkMin: Math.round(walkSec / 60),
      lines,
      fare:
        fareText || money
          ? {
              text: fareText ?? `${money?.amount ?? ''} ${money?.currency ?? ''}`.trim(),
              amount: money?.amount ?? null,
              currency: money?.currency ?? null,
            }
          : null,
    });
    if (out.length >= MAX_LIVE_OPTIONS) break;
  }
  return out;
}

/** computeRoutes (DRIVE) JSON → the first route's time and distance, or null. */
export function mapDriveResponse(json: unknown): LiveDrive | null {
  const r = arr(at(json, 'routes'))[0];
  const durationMin = minutes(at(r, 'duration'));
  if (durationMin === null) return null;
  return {
    durationMin,
    durationText: textOf(at(r, 'localizedValues', 'duration')),
    distanceKm: km(at(r, 'distanceMeters')),
    distanceText: textOf(at(r, 'localizedValues', 'distance')),
  };
}

export class GoogleRoutesError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GoogleRoutesError';
  }
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class GoogleRoutesProvider implements TransitRoutesProvider {
  readonly name = 'google';
  readonly requestsPerLookup = 2;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly fetchImpl: FetchLike = (u, i) => fetch(u, i),
    private readonly endpoint = GOOGLE_ROUTES_ENDPOINT,
    private readonly timeoutMs = 8000,
  ) {
    if (!apiKey)
      throw new ProviderNotConfiguredError('GoogleRoutesProvider', 'GOOGLE_MAPS_API_KEY');
  }

  private async call(mode: 'TRANSIT' | 'DRIVE', q: LiveRoutesQuery): Promise<unknown> {
    const send = async (language: string) => {
      const req = buildRoutesRequest(mode, { ...q, language }, this.apiKey ?? '', this.endpoint);
      return this.fetchImpl(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    };
    let res = await send(q.language);
    if (res.status === 400 && q.language !== 'en') {
      const text = await res.text().catch(() => '');
      // An unsupported languageCode: ask once more in English rather than show nothing.
      if (/language/i.test(text)) res = await send('en');
      else throw new GoogleRoutesError(400, `Routes API ${mode} 400`);
    }
    if (!res.ok) throw new GoogleRoutesError(res.status, `Routes API ${mode} ${res.status}`);
    return res.json();
  }

  async routes(q: LiveRoutesQuery): Promise<LiveRoutesResult> {
    const [transit, drive] = await Promise.allSettled([
      this.call('TRANSIT', q),
      this.call('DRIVE', q),
    ]);
    if (transit.status === 'rejected' && drive.status === 'rejected') throw transit.reason;
    return {
      options: transit.status === 'fulfilled' ? mapTransitResponse(transit.value) : [],
      drive: drive.status === 'fulfilled' ? mapDriveResponse(drive.value) : null,
    };
  }
}

/**
 * Off by default (owner decision, 27 Dec 2026: the paid Routes API stays off; the free Maps
 * Embed map and the plain directions link are shown instead). Only an explicit choice turns the
 * "Canlı marşrutlar" block on:
 * - `TRANSIT_ROUTES_PROVIDER=google` + `GOOGLE_MAPS_API_KEY` → Google (no key → null);
 * - `TRANSIT_ROUTES_PROVIDER=mock` → mock outside production (in production only with
 *   ALLOW_MOCK_ROUTES=1, local test server only);
 * - empty / `off` → null (the block is hidden).
 */
export function createTransitRoutesProvider(
  env: Record<string, string | undefined> = process.env,
  fetchImpl?: FetchLike,
): TransitRoutesProvider | null {
  const choice = (env.TRANSIT_ROUTES_PROVIDER ?? '').trim();
  if (choice === '' || choice === 'off') return null;
  if (choice === 'mock') {
    return env.NODE_ENV === 'production' && env.ALLOW_MOCK_ROUTES !== '1'
      ? null
      : new MockTransitRoutesProvider();
  }
  if (choice !== 'google')
    throw new Error(`Unknown TRANSIT_ROUTES_PROVIDER "${choice}" (expected off | google | mock)`);
  const key = env.GOOGLE_MAPS_API_KEY?.trim();
  return key ? new GoogleRoutesProvider(key, fetchImpl) : null;
}

// ---------- Cache + daily cap ----------

/** GOOGLE_ROUTES_CACHE_SECONDS: default 1 h, clamped to 0…24 h (0 = no cache). */
export function parseRoutesCacheSeconds(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_ROUTES_CACHE_SECONDS;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_ROUTES_CACHE_SECONDS;
  return Math.min(MAX_ROUTES_CACHE_SECONDS, Math.max(0, Math.floor(n)));
}

/** GOOGLE_ROUTES_DAILY_CAP: Google requests per UTC day, default 500 (0 = none). */
export function parseRoutesDailyCap(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_ROUTES_DAILY_CAP;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_ROUTES_DAILY_CAP;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

export function liveRoutesCacheKey(provider: string, q: LiveRoutesQuery) {
  return `live-routes:v1:${provider}:${q.language}:${hash(`${q.origin}|${q.destination}`)}`;
}

export type LiveRoutesOutcome =
  | { status: 'ok' | 'empty'; result: LiveRoutesResult; cached: boolean }
  | { status: 'unavailable'; reason: 'cap' | 'counter' };

/**
 * Cache first; on a miss, Google lookups first reserve their requests in the daily counter and
 * are refused (block hidden) once the cap is reached or when the counter cannot be read (fails
 * closed). Provider errors are thrown to the caller (shown as "try again").
 */
export async function loadLiveRoutes(a: {
  provider: TransitRoutesProvider;
  query: LiveRoutesQuery;
  cache?: Cache;
  cacheSeconds: number;
  counter: CounterStore;
  dailyCap: number;
  now?: () => number;
}): Promise<LiveRoutesOutcome> {
  const key = liveRoutesCacheKey(a.provider.name, a.query);
  const outcome = (result: LiveRoutesResult, cached: boolean): LiveRoutesOutcome => ({
    status: result.options.length || result.drive ? 'ok' : 'empty',
    result,
    cached,
  });
  if (a.cache && a.cacheSeconds > 0) {
    try {
      const hit = await a.cache.get<LiveRoutesResult>(key);
      if (hit) return outcome(hit, true);
    } catch {
      /* cache down: go on */
    }
  }
  const cost = a.provider.requestsPerLookup;
  if (cost > 0) {
    if (a.dailyCap <= 0) return { status: 'unavailable', reason: 'cap' };
    const day = new Date((a.now ?? Date.now)()).toISOString().slice(0, 10);
    try {
      let n = 0;
      for (let i = 0; i < cost; i++)
        n = await a.counter.incr(`google-routes-day:${day}`, 2 * 86_400);
      if (n > a.dailyCap) return { status: 'unavailable', reason: 'cap' };
    } catch {
      return { status: 'unavailable', reason: 'counter' };
    }
  }
  const result = await a.provider.routes(a.query);
  const trimmed = { options: result.options.slice(0, MAX_LIVE_OPTIONS), drive: result.drive };
  if (a.cache && a.cacheSeconds > 0) {
    try {
      await a.cache.set(key, trimmed, a.cacheSeconds);
    } catch {
      /* ignore */
    }
  }
  return outcome(trimmed, false);
}
