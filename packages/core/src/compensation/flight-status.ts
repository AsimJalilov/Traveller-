import { ProviderNotConfiguredError } from '../providers/errors';
import { stableUnit } from '../travel/providers';
import { parseFlightNumber } from './carriers';

export type FlightState = 'scheduled' | 'landed' | 'cancelled' | 'diverted' | 'unknown';

export interface FlightStatus {
  provider: string;
  flightNumber: string; // normalized, e.g. "TK342"
  date: string; // YYYY-MM-DD, scheduled departure (local)
  from: string | null;
  to: string | null;
  state: FlightState;
  /** Delay at arrival in minutes; null when unknown or cancelled. */
  arrivalDelayMinutes: number | null;
}

/** Live state of one flight leg as the provider reports it. */
export type LiveFlightState =
  'scheduled' | 'departed' | 'landed' | 'cancelled' | 'diverted' | 'unknown';

/**
 * One end of a flight. Times are the airport's local time with its UTC offset
 * ("2027-01-05T10:00+04:00"), so they can be shown as printed on the ticket and still compared
 * as instants. Never converted to the viewer's time zone.
 */
export interface FlightPoint {
  airport: string | null;
  scheduled: string | null;
  /** Revised / predicted time; null when the provider has none. */
  estimated: string | null;
  /** Actual (runway / block) time once it happened. */
  actual: string | null;
  terminal: string | null;
  gate: string | null;
}

export interface LiveFlightStatus {
  provider: string;
  flightNumber: string;
  /** Local departure date asked for (YYYY-MM-DD). */
  date: string;
  state: LiveFlightState;
  departure: FlightPoint;
  arrival: FlightPoint;
  /** Minutes late at departure / arrival (estimated or actual vs scheduled); null when unknown. */
  departureDelayMinutes: number | null;
  arrivalDelayMinutes: number | null;
  /** IATA code of the airport it landed at instead, when the provider says. */
  divertedTo: string | null;
  airline: string | null;
  /** True when the number asked for is a codeshare (another airline flies it). */
  codeshare: boolean;
  /** Operating flight number for a codeshare, when the provider says. */
  operatingFlight: string | null;
  /** Legs under this number on that day (the first one is shown). */
  legs: number;
  /** When the provider last updated the data (UTC ISO), or when we read it. */
  updatedAt: string;
}

export interface FlightStatusProvider {
  readonly name: string;
  /** Final outcome for the compensation check. */
  getStatus(flightNumber: string, date: string): Promise<FlightStatus | null>;
  /** Live status for flight alerts; null when the flight is not found. */
  getLiveStatus(flightNumber: string, date: string): Promise<LiveFlightStatus | null>;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MIN = 60_000;

/** Minutes between two local-with-offset times (b − a), or null. */
export function minutesBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const x = Date.parse(a);
  const y = Date.parse(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return Math.round((y - x) / MIN);
}

/** "2027-01-05T10:00+04:00" for an instant shown at a fixed UTC offset (minutes). */
export function localIso(ms: number, offsetMinutes: number): string {
  const d = new Date(ms + offsetMinutes * MIN);
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  const off = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return `${d.toISOString().slice(0, 16)}${off}`;
}

const delayOf = (p: FlightPoint) => {
  const m = minutesBetween(p.scheduled, p.actual ?? p.estimated);
  return m === null ? null : Math.max(0, m);
};

/** Fills the delay fields from the departure / arrival points. */
export function withDelays(
  s: Omit<LiveFlightStatus, 'departureDelayMinutes' | 'arrivalDelayMinutes'>,
): LiveFlightStatus {
  return {
    ...s,
    departureDelayMinutes: s.state === 'cancelled' ? null : delayOf(s.departure),
    arrivalDelayMinutes: s.state === 'cancelled' ? null : delayOf(s.arrival),
  };
}

/** Live status → the compensation check's final outcome. */
export function liveToFinalStatus(l: LiveFlightStatus): FlightStatus {
  const state: FlightState =
    l.state === 'departed' ? 'scheduled' : l.state === 'landed' ? 'landed' : l.state;
  return {
    provider: l.provider,
    flightNumber: l.flightNumber,
    date: l.date,
    from: l.departure.airport,
    to: l.arrival.airport,
    state,
    arrivalDelayMinutes: l.state === 'cancelled' ? null : l.arrivalDelayMinutes,
  };
}

// ---------- Mock ----------

interface Scenario {
  from: string;
  to: string;
  fromOffset: number; // minutes
  toOffset: number;
  /** Scheduled departure, minutes after 00:00 local on the date. */
  depLocalMinutes: number;
  durationMinutes: number;
  /** Status at `now`, given scheduled departure / arrival instants (ms). */
  at(now: number, dep: number, arr: number): MockMoment;
}

interface MockMoment {
  state?: LiveFlightState;
  delay?: number;
  gate?: string | null;
  terminal?: string | null;
  divertedTo?: string | null;
}

const H = 60 * MIN;
const flow = (now: number, dep: number, arr: number, delay = 0): LiveFlightState =>
  now >= arr + delay * MIN ? 'landed' : now >= dep + delay * MIN ? 'departed' : 'scheduled';

const GYD_IST = { from: 'GYD', to: 'IST', fromOffset: 240, toOffset: 180, durationMinutes: 150 };
const IST_GYD = { from: 'IST', to: 'GYD', fromOffset: 180, toOffset: 240, durationMinutes: 150 };

/**
 * Scripted test flights (carrier "ZZ", any date) for tests, smoke runs and a worker run with a
 * fake clock: each story is relative to the scheduled departure. See the spec's table.
 */
export const MOCK_FLIGHT_SCENARIOS: Record<string, Scenario> = {
  ZZ1: {
    ...GYD_IST,
    depLocalMinutes: 600,
    at: (n, d, a) => ({ state: flow(n, d, a), gate: n >= d - 3 * H ? 'A5' : null }),
  },
  ZZ2: {
    ...GYD_IST,
    depLocalMinutes: 600,
    at: (n, d, a) => {
      const delay = n >= d - 3 * H ? 45 : 0;
      return { state: flow(n, d, a, delay), delay, gate: n >= d - 3 * H ? 'A7' : null };
    },
  },
  ZZ3: {
    from: 'VIE',
    to: 'GYD',
    fromOffset: 60,
    toOffset: 240,
    durationMinutes: 240,
    depLocalMinutes: 600,
    at: (n, d, a) => {
      const delay = n >= d - 4 * H ? 200 : 0;
      return { state: flow(n, d, a, delay), delay };
    },
  },
  ZZ4: {
    ...IST_GYD,
    depLocalMinutes: 600,
    at: (n, d, a) => (n >= d - 5 * H ? { state: 'cancelled' } : { state: flow(n, d, a) }),
  },
  ZZ5: {
    ...GYD_IST,
    depLocalMinutes: 600,
    at: (n, d, a) => ({
      state: flow(n, d, a),
      gate: n >= d - 90 * MIN ? 'B12' : n >= d - 4 * H ? 'A5' : null,
    }),
  },
  ZZ6: {
    ...GYD_IST,
    depLocalMinutes: 600,
    at: (n, d, a) =>
      n >= a - 30 * MIN
        ? { state: 'diverted', divertedTo: 'SAW' }
        : { state: flow(n, d, a), gate: 'A3' },
  },
  ZZ7: {
    ...GYD_IST,
    depLocalMinutes: 600,
    at: (n, d, a) => ({
      state: flow(n, d, a),
      terminal: n >= d - 2 * H ? '2' : n >= d - 4 * H ? '1' : null,
    }),
  },
  ZZ8: {
    ...GYD_IST,
    depLocalMinutes: 23 * 60 + 30,
    durationMinutes: 160,
    at: (n, d, a) => {
      const delay = n >= d - 2 * H ? 20 : 0;
      return { state: flow(n, d, a, delay), delay };
    },
  },
};

/** Deterministic fake statuses so the claim flow and flight alerts work without an API key. */
export class MockFlightStatusProvider implements FlightStatusProvider {
  readonly name = 'mock';
  constructor(private readonly now: () => Date = () => new Date()) {}

  async getStatus(flightNumber: string, date: string): Promise<FlightStatus | null> {
    const fn = parseFlightNumber(flightNumber);
    if (!fn || !DAY.test(date)) return null;
    const id = `${fn.carrier}${fn.number}`;
    const u = stableUnit(`status-${id}-${date}`);
    const state: FlightState = u < 0.12 ? 'cancelled' : 'landed';
    const delay =
      state === 'cancelled' ? null : u < 0.5 ? Math.round(u * 120) : Math.round(60 + u * 300);
    return {
      provider: this.name,
      flightNumber: id,
      date,
      from: null,
      to: null,
      state,
      arrivalDelayMinutes: delay,
    };
  }

  async getLiveStatus(flightNumber: string, date: string): Promise<LiveFlightStatus | null> {
    const fn = parseFlightNumber(flightNumber);
    if (!fn || !DAY.test(date)) return null;
    const id = `${fn.carrier}${fn.number}`;
    const now = this.now().getTime();
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const sc = MOCK_FLIGHT_SCENARIOS[id];
    // Other numbers: on time, 12:00 → 14:00 UTC, no airports (the card says "Test məlumatı").
    const s: Scenario = sc ?? {
      from: '',
      to: '',
      fromOffset: 0,
      toOffset: 0,
      depLocalMinutes: 12 * 60,
      durationMinutes: 120,
      at: (n, d, a) => ({ state: flow(n, d, a) }),
    };
    const dep = midnight + (s.depLocalMinutes - s.fromOffset) * MIN;
    const arr = dep + s.durationMinutes * MIN;
    const m = s.at(now, dep, arr);
    const state = m.state ?? 'scheduled';
    const delay = m.delay ?? 0;
    const departed = state === 'departed' || state === 'landed' || state === 'diverted';
    const landed = state === 'landed' || state === 'diverted';
    return withDelays({
      provider: this.name,
      flightNumber: id,
      date,
      state,
      departure: {
        airport: s.from || null,
        scheduled: localIso(dep, s.fromOffset),
        estimated: localIso(dep + delay * MIN, s.fromOffset),
        actual: departed ? localIso(dep + delay * MIN, s.fromOffset) : null,
        terminal: m.terminal ?? null,
        gate: m.gate ?? null,
      },
      arrival: {
        airport: s.to || null,
        scheduled: localIso(arr, s.toOffset),
        estimated: localIso(arr + delay * MIN, s.toOffset),
        actual: landed ? localIso(arr + delay * MIN, s.toOffset) : null,
        terminal: null,
        gate: null,
      },
      divertedTo: m.divertedTo ?? null,
      airline: null,
      codeshare: false,
      operatingFlight: null,
      legs: 1,
      updatedAt: new Date(now).toISOString(),
    });
  }
}

// ---------- AeroDataBox ----------

type Fetch = typeof fetch;

interface AdbTime {
  utc?: string;
  local?: string;
}
interface AdbPoint {
  airport?: { iata?: string; icao?: string; name?: string };
  scheduledTime?: AdbTime;
  revisedTime?: AdbTime;
  predictedTime?: AdbTime;
  runwayTime?: AdbTime;
  /** Older response shape. */
  scheduledTimeLocal?: string;
  actualTimeLocal?: string;
  terminal?: string;
  gate?: string;
}
export interface AdbFlight {
  number?: string;
  status?: string;
  codeshareStatus?: string;
  departure?: AdbPoint;
  arrival?: AdbPoint;
  airline?: { name?: string; iata?: string };
  lastUpdatedUtc?: string;
}

/** "2027-01-05 10:00+04:00" (AeroDataBox local time) → "2027-01-05T10:00+04:00". */
export function adbTime(t: string | undefined | null): string | null {
  if (!t) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(
    t.trim(),
  );
  if (!m) return null;
  const off =
    !m[3] || m[3] === 'Z'
      ? '+00:00'
      : m[3].includes(':')
        ? m[3]
        : `${m[3].slice(0, 3)}:${m[3].slice(3)}`;
  return `${m[1]}T${m[2]}${off}`;
}

const ADB_STATE: Record<string, LiveFlightState> = {
  Unknown: 'unknown',
  Expected: 'scheduled',
  CheckIn: 'scheduled',
  Boarding: 'scheduled',
  GateClosed: 'scheduled',
  Delayed: 'scheduled',
  Departed: 'departed',
  EnRoute: 'departed',
  Approaching: 'departed',
  Arrived: 'landed',
  Canceled: 'cancelled',
  CanceledUncertain: 'cancelled',
  Diverted: 'diverted',
};

const txt = (v: string | undefined | null) => (v && v.trim() ? v.trim() : null);

function adbPoint(p: AdbPoint | undefined, happened: boolean): FlightPoint {
  return {
    airport: txt(p?.airport?.iata),
    scheduled: adbTime(p?.scheduledTime?.local ?? p?.scheduledTimeLocal),
    estimated: adbTime(p?.revisedTime?.local ?? p?.predictedTime?.local),
    actual: happened
      ? adbTime(p?.runwayTime?.local ?? p?.revisedTime?.local ?? p?.actualTimeLocal)
      : null,
    terminal: txt(p?.terminal),
    gate: txt(p?.gate),
  };
}

/** Maps one AeroDataBox flight (of `legs`) to our live status. Exported for tests. */
export function mapAdbFlight(
  f: AdbFlight,
  flightNumber: string,
  date: string,
  legs: number,
  now: Date,
): LiveFlightStatus {
  const state = ADB_STATE[f.status ?? 'Unknown'] ?? 'unknown';
  const departed = state === 'departed' || state === 'landed' || state === 'diverted';
  const landed = state === 'landed';
  return withDelays({
    provider: 'aerodatabox',
    flightNumber,
    date,
    state,
    departure: adbPoint(f.departure, departed),
    arrival: adbPoint(f.arrival, landed),
    divertedTo: null,
    airline: txt(f.airline?.name),
    codeshare: f.codeshareStatus === 'IsCodeshared',
    operatingFlight: null,
    legs,
    updatedAt: f.lastUpdatedUtc
      ? new Date(Date.parse(adbTime(f.lastUpdatedUtc) ?? '') || now.getTime()).toISOString()
      : now.toISOString(),
  });
}

/**
 * AeroDataBox flight status (`GET /flights/number/{number}/{dateLocal}`), via RapidAPI by
 * default (`X-RapidAPI-Key` / `X-RapidAPI-Host`); API.Market hosts use `x-magicapi-key`.
 * Only the flight number and date are sent. Implemented against the documented response shape;
 * NOT yet tested against the real API (needs FLIGHT_STATUS_API_KEY).
 */
export class AeroDataBoxFlightStatusProvider implements FlightStatusProvider {
  readonly name = 'aerodatabox';
  private readonly host: string;
  constructor(
    private readonly key: string | undefined,
    host: string | undefined = undefined,
    private readonly fetchImpl: Fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {
    if (!key)
      throw new ProviderNotConfiguredError(
        'AeroDataBoxFlightStatusProvider',
        'FLIGHT_STATUS_API_KEY',
      );
    this.host = (host || 'aerodatabox.p.rapidapi.com')
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');
  }

  private headers(): Record<string, string> {
    const key = this.key ?? '';
    if (this.host.includes('api.market'))
      return { 'x-magicapi-key': key, Accept: 'application/json' };
    return {
      'X-RapidAPI-Key': key,
      'X-RapidAPI-Host': this.host.split('/')[0] ?? this.host,
      Accept: 'application/json',
    };
  }

  async getLiveStatus(flightNumber: string, date: string): Promise<LiveFlightStatus | null> {
    const fn = parseFlightNumber(flightNumber);
    if (!fn || !DAY.test(date)) return null;
    const id = `${fn.carrier}${fn.number}`;
    const url = `https://${this.host}/flights/number/${encodeURIComponent(id)}/${date}?withAircraftImage=false&withLocation=false&dateLocalRole=Departure`;
    const res = await this.fetchImpl(url, { headers: this.headers() });
    if (res.status === 204 || res.status === 404) return null;
    if (res.status === 429) throw new Error('AeroDataBox rate limited (429)');
    if (!res.ok) throw new Error(`AeroDataBox HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as AdbFlight[] | null;
    if (!Array.isArray(body) || body.length === 0) return null;
    // Several legs under one number: the first leg leaving on that local date.
    const leg =
      body.find((f) =>
        adbTime(f.departure?.scheduledTime?.local ?? f.departure?.scheduledTimeLocal)?.startsWith(
          date,
        ),
      ) ?? body[0];
    if (!leg) return null;
    return mapAdbFlight(leg, id, date, body.length, this.now());
  }

  async getStatus(flightNumber: string, date: string): Promise<FlightStatus | null> {
    const l = await this.getLiveStatus(flightNumber, date);
    return l ? liveToFinalStatus(l) : null;
  }
}

/** FLIGHT_STATUS_PROVIDER: mock (default) | aerodatabox (FLIGHT_STATUS_API_KEY); `api` = aerodatabox. */
export function createFlightStatusProvider(
  env: Record<string, string | undefined> = process.env,
): FlightStatusProvider {
  const name = env.FLIGHT_STATUS_PROVIDER || 'mock';
  if (name === 'mock') return new MockFlightStatusProvider();
  if (name === 'aerodatabox' || name === 'api')
    return new AeroDataBoxFlightStatusProvider(
      env.FLIGHT_STATUS_API_KEY,
      env.FLIGHT_STATUS_API_HOST,
    );
  throw new Error(`Unknown FLIGHT_STATUS_PROVIDER "${name}" (expected mock | aerodatabox)`);
}
