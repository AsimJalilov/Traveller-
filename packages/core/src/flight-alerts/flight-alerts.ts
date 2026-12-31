import { z } from 'zod';
import { findAirport } from '../compensation/airports';
import { parseFlightNumber } from '../compensation/carriers';
import { assessClaim } from '../compensation/engine';
import type { LiveFlightStatus } from '../compensation/flight-status';

/**
 * Canlı uçuş bildirişləri (spec docs/specs/2026-12-31-flight-alerts.md): input rules, polling
 * cadence, change detection and the compensation offer. Pure functions; the worker and the web
 * app share them.
 */

export const MAX_FLIGHTS_PER_TRIP = 6;
export const MAX_ACTIVE_FLIGHTS = 20;
export const DELAY_THRESHOLDS = [15, 30, 60] as const;
export type DelayThreshold = (typeof DELAY_THRESHOLDS)[number];
/** A delay notice repeats only when the delay grows by at least this much more. */
export const DELAY_REPEAT_STEP_MINUTES = 30;
/** Arrival delay from which the compensation check is offered (EU261 / UK261 3 h). */
export const COMPENSATION_DELAY_MINUTES = 180;

export function defaultDelayThreshold(env: Record<string, string | undefined> = process.env) {
  const n = Number(env.FLIGHT_ALERT_DELAY_MINUTES);
  return (DELAY_THRESHOLDS as readonly number[]).includes(n) ? (n as DelayThreshold) : 15;
}

/** "j2 8023" → "J28023"; null when it is not a flight number. */
export function normalizeFlightNumber(raw: string): string | null {
  const fn = parseFlightNumber(raw);
  return fn ? `${fn.carrier}${fn.number}` : null;
}

/** "J28023" → "J2 8023" for display. */
export function displayFlightNumber(n: string): string {
  const fn = parseFlightNumber(n);
  return fn ? `${fn.carrier} ${fn.number}` : n;
}

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Flight dates allowed for a trip: start − 1 day … end + 1 day (local departure date). */
export function flightDateWindow(tripStart: string, tripEnd: string) {
  return { min: addDays(tripStart, -1), max: addDays(tripEnd, 1) };
}

export type FlightInputError = 'flight_invalid' | 'date_invalid' | 'threshold_invalid';

export const flightInputSchema = z.object({
  flightNumber: z.string().max(12),
  date: z.string().max(10),
  delayThreshold: z.coerce.number().int().optional(),
});

/** Validates a new tracked flight for a trip (or a booking when no window is given). */
export function parseFlightInput(
  raw: { flightNumber?: unknown; date?: unknown; delayThreshold?: unknown },
  window: { min: string; max: string } | null,
  fallbackThreshold: DelayThreshold = 15,
):
  | { ok: true; data: { flightNumber: string; date: string; delayThreshold: DelayThreshold } }
  | {
      ok: false;
      errors: Partial<Record<'flightNumber' | 'date' | 'delayThreshold', FlightInputError>>;
    } {
  const errors: Partial<Record<'flightNumber' | 'date' | 'delayThreshold', FlightInputError>> = {};
  const number =
    typeof raw.flightNumber === 'string'
      ? normalizeFlightNumber(raw.flightNumber.slice(0, 12))
      : null;
  if (!number) errors.flightNumber = 'flight_invalid';
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  const validDay =
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
  if (!validDay || (window && (date < window.min || date > window.max)))
    errors.date = 'date_invalid';
  let threshold: DelayThreshold = fallbackThreshold;
  if (
    raw.delayThreshold !== undefined &&
    raw.delayThreshold !== null &&
    raw.delayThreshold !== ''
  ) {
    const n = Number(raw.delayThreshold);
    if ((DELAY_THRESHOLDS as readonly number[]).includes(n)) threshold = n as DelayThreshold;
    else errors.delayThreshold = 'threshold_invalid';
  }
  if (Object.keys(errors).length || !number) return { ok: false, errors };
  return { ok: true, data: { flightNumber: number, date, delayThreshold: threshold } };
}

// ---------- Polling cadence ----------

const MIN = 60_000;
const HOUR = 60 * MIN;
const t = (iso: string | null | undefined) => {
  if (!iso) return null;
  const v = Date.parse(iso);
  return Number.isFinite(v) ? v : null;
};

/** States after which a flight is never polled again. */
export const FINAL_STATES = new Set(['landed', 'cancelled', 'diverted']);

/**
 * When to ask the provider next, or null when tracking is over.
 * - no status yet: first look at 00:00 UTC two days before the local date (≥ 24 h before any
 *   local departure on that date), then as below once the schedule is known;
 * - T−24 h … T−6 h every 6 h; T−6 h … T−3 h hourly; last 3 h and until take-off every 20 min;
 *   airborne every 45 min; stop when landed / cancelled / diverted, or 12 h after the
 *   scheduled arrival (2 days after the date when nothing was ever found).
 */
export function nextFlightCheck(
  i: { date: string; status: LiveFlightStatus | null },
  now: Date,
): Date | null {
  const n = now.getTime();
  const s = i.status;
  if (s && FINAL_STATES.has(s.state)) return null;
  const dayStart = Date.parse(`${i.date}T00:00:00Z`);
  const dep = s ? (t(s.departure.estimated) ?? t(s.departure.scheduled)) : null;
  const arrSched = s ? (t(s.arrival.scheduled) ?? (dep !== null ? dep + 6 * HOUR : null)) : null;
  if (!s || dep === null || s.state === 'unknown') {
    const first = dayStart - 2 * 24 * HOUR;
    const end = dayStart + 2 * 24 * HOUR;
    if (n >= end) return null;
    if (n < first) return new Date(first);
    return new Date(Math.min(end, n + 3 * HOUR));
  }
  if (arrSched !== null && n >= arrSched + 12 * HOUR) return null;
  if (s.state === 'departed') return new Date(n + 45 * MIN);
  const left = dep - n;
  if (left > 24 * HOUR) return new Date(dep - 24 * HOUR);
  if (left > 6 * HOUR) return new Date(Math.min(n + 6 * HOUR, dep - 6 * HOUR));
  if (left > 3 * HOUR) return new Date(Math.min(n + HOUR, dep - 3 * HOUR));
  return new Date(n + 20 * MIN);
}

/** After a provider error: try again in 30 min (while tracking is not over). */
export function retryAfterError(now: Date) {
  return new Date(now.getTime() + 30 * MIN);
}

// ---------- Change detection ----------

export type FlightEvent =
  | { kind: 'delay'; minutes: number; newTime: string | null; gate: string | null }
  | { kind: 'delay_reduced'; minutes: number; newTime: string | null }
  | { kind: 'cancelled' }
  | { kind: 'diverted'; airport: string | null }
  | { kind: 'gate'; from: string; to: string }
  | { kind: 'terminal'; from: string; to: string };

/** Dedupe value of an event (hashed before it is stored). */
export function eventKey(e: FlightEvent): string {
  switch (e.kind) {
    case 'delay':
      return `delay:${e.minutes}`;
    case 'delay_reduced':
      return `delay_reduced:${e.minutes}`;
    case 'cancelled':
      return 'cancelled';
    case 'diverted':
      return `diverted:${e.airport ?? ''}`;
    case 'gate':
      return `gate:${e.to}`;
    case 'terminal':
      return `terminal:${e.to}`;
  }
}

/**
 * Events between the last stored status and the new one. `notifiedDelay` is the delay we last
 * told the user about (null: none or back under the threshold). The first status only sets the
 * baseline for gate and terminal.
 */
export function flightEvents(
  prev: LiveFlightStatus | null,
  next: LiveFlightStatus,
  threshold: number,
  notifiedDelay: number | null,
): { events: FlightEvent[]; notifiedDelay: number | null } {
  const events: FlightEvent[] = [];
  let notified = notifiedDelay;
  if (next.state === 'cancelled') {
    if (prev?.state !== 'cancelled') events.push({ kind: 'cancelled' });
    return { events, notifiedDelay: notified };
  }
  if (next.state === 'diverted') {
    if (prev?.state !== 'diverted') events.push({ kind: 'diverted', airport: next.divertedTo });
    return { events, notifiedDelay: notified };
  }
  if (next.state === 'scheduled') {
    const d = next.departureDelayMinutes ?? 0;
    const newTime = next.departure.estimated;
    if (d >= threshold && (notified === null || d >= notified + DELAY_REPEAT_STEP_MINUTES)) {
      events.push({ kind: 'delay', minutes: d, newTime, gate: next.departure.gate });
      notified = d;
    } else if (notified !== null && d < threshold) {
      events.push({
        kind: 'delay_reduced',
        minutes: d,
        newTime: newTime ?? next.departure.scheduled,
      });
      notified = null;
    }
    const g0 = prev?.departure.gate;
    const g1 = next.departure.gate;
    if (g0 && g1 && g0 !== g1) events.push({ kind: 'gate', from: g0, to: g1 });
    const t0 = prev?.departure.terminal;
    const t1 = next.departure.terminal;
    if (t0 && t1 && t0 !== t1) events.push({ kind: 'terminal', from: t0, to: t1 });
  }
  return { events, notifiedDelay: notified };
}

// ---------- Compensation offer ----------

export interface CompensationQuery {
  flight: string;
  date: string;
  from: string;
  to: string;
  type: 'delay' | 'cancellation';
  delay?: number;
}

/**
 * The compensation check is offered on a cancellation or an arrival delay ≥ 3 h, only when the
 * rule engine (reason unknown, short notice) says the route and carrier may be eligible.
 */
export function compensationOffer(s: LiveFlightStatus): CompensationQuery | null {
  const from = s.departure.airport;
  const to = s.arrival.airport;
  if (!from || !to || !findAirport(from) || !findAirport(to)) return null;
  const cancelled = s.state === 'cancelled';
  const delay = s.arrivalDelayMinutes ?? 0;
  if (!cancelled && delay < COMPENSATION_DELAY_MINUTES) return null;
  const carrier = parseFlightNumber(s.operatingFlight ?? s.flightNumber)?.carrier;
  if (!carrier) return null;
  const a = assessClaim({
    from,
    to,
    carrier,
    disruption: cancelled ? 'cancellation' : 'delay',
    arrivalDelayMinutes: delay,
    noticeDays: 0,
    reason: 'unknown',
  });
  if (a.outcome !== 'eligible' && a.outcome !== 'reduced') return null;
  return cancelled
    ? { flight: s.flightNumber, date: s.date, from, to, type: 'cancellation' }
    : { flight: s.flightNumber, date: s.date, from, to, type: 'delay', delay };
}

export function compensationPath(locale: string, q: CompensationQuery) {
  const p = new URLSearchParams({
    flight: q.flight,
    date: q.date,
    from: q.from,
    to: q.to,
    type: q.type,
    ...(q.delay !== undefined ? { delay: String(q.delay) } : {}),
  });
  return `/${locale}/compensation?${p.toString()}`;
}

// ---------- Display ----------

export type FlightDisplayState =
  | 'pending'
  | 'scheduled'
  | 'delayed'
  | 'departed'
  | 'landed'
  | 'cancelled'
  | 'diverted'
  | 'unknown';

export function flightDisplayState(
  s: LiveFlightStatus | null,
  threshold: number,
): FlightDisplayState {
  if (!s) return 'pending';
  if (s.state === 'scheduled')
    return (s.departureDelayMinutes ?? 0) >= threshold ? 'delayed' : 'scheduled';
  return s.state;
}

/** States that need the user's attention (the trip row opens itself). */
export const ATTENTION_STATES: ReadonlySet<FlightDisplayState> = new Set([
  'delayed',
  'cancelled',
  'diverted',
]);

/** "HH:MM" as printed in the time string (airport local time). */
export function localClock(iso: string | null): string | null {
  const m = iso ? /T(\d{2}:\d{2})/.exec(iso) : null;
  return m?.[1] ?? null;
}

/** Local calendar day of the time string. */
export function flightLocalDay(iso: string | null): string | null {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null;
}

/** Days the arrival's local date is after the departure's ("+1" for overnight flights). */
export function arrivalDayShift(dep: string | null, arr: string | null): number {
  const a = flightLocalDay(dep);
  const b = flightLocalDay(arr);
  if (!a || !b) return 0;
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

// ---------- Trip ↔ booking ----------

export interface TripLike {
  id: string;
  startDate: string;
  endDate: string;
  originAirport: string;
  destinationCode: string;
}

/**
 * The trip a Duffel booking belongs to: departure day within start − 1 … end + 1 and either the
 * same origin airport or a destination airport in the trip's country. Earliest start wins.
 */
export function matchBookingToTrip<T extends TripLike>(
  b: { departDay: string; origin: string; destination: string },
  trips: readonly T[],
): T | null {
  const destCountry = findAirport(b.destination)?.country ?? null;
  const hits = trips.filter((tr) => {
    const w = flightDateWindow(tr.startDate, tr.endDate);
    if (b.departDay < w.min || b.departDay > w.max) return false;
    return (
      tr.originAirport === b.origin || (destCountry !== null && destCountry === tr.destinationCode)
    );
  });
  return [...hits].sort((x, y) => x.startDate.localeCompare(y.startDate))[0] ?? null;
}

// ---------- Switches ----------

/**
 * Live flight status is on unless FLIGHT_ALERTS_ENABLED=false. In production the mock provider
 * would send made-up notices, so it is refused there unless ALLOW_MOCK_FLIGHT_STATUS=1 (the
 * local test server only).
 */
export function flightAlertsEnabled(env: Record<string, string | undefined> = process.env) {
  if (env.FLIGHT_ALERTS_ENABLED === 'false') return false;
  const provider = env.FLIGHT_STATUS_PROVIDER || 'mock';
  if (provider === 'mock' && env.NODE_ENV === 'production')
    return env.ALLOW_MOCK_FLIGHT_STATUS === '1';
  return true;
}

/** FLIGHT_STATUS_DAILY_CAP: provider calls per UTC day (default 300, 0 = no calls). */
export function flightStatusDailyCap(env: Record<string, string | undefined> = process.env) {
  const raw = env.FLIGHT_STATUS_DAILY_CAP;
  if (raw === undefined || raw.trim() === '') return 300;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 300;
}

/** BOOKING_CHANGE_POLL_HOURS: how often each upcoming booking is re-read (default 6, 1–48). */
export function bookingChangePollHours(env: Record<string, string | undefined> = process.env) {
  const n = Number(env.BOOKING_CHANGE_POLL_HOURS);
  return Number.isFinite(n) && n >= 1 && n <= 48 ? n : 6;
}
