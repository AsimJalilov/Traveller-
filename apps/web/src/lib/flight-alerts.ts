import 'server-only';
import {
  ATTENTION_STATES,
  DELAY_THRESHOLDS,
  MAX_FLIGHTS_PER_TRIP,
  arrivalDayShift,
  compensationOffer,
  compensationPath,
  defaultDelayThreshold,
  displayFlightNumber,
  flightAlertsEnabled,
  flightDateWindow,
  flightDisplayState,
  localClock,
  matchBookingToTrip,
  normalizeFlightNumber,
  parseFlightInput,
  isoDay,
  type FlightDisplayState,
} from '@travelapp/core';
import type { OfferSlice } from '@travelapp/core/booking';
import {
  FlightAlertError,
  flightRepo,
  getPrisma,
  tripRepo,
  type BookingChangeRecord,
  type FlightRecord,
} from '@travelapp/db';
import {
  flightDay,
  format,
  formatTimeAgo,
  getMessages,
  plural,
  type Locale,
} from '@travelapp/i18n';
import { legalInfo } from '@/lib/legal';

/** Canlı uçuş bildirişləri (spec docs/specs/2026-12-31-flight-alerts.md): web + API views. */
export const flightAlertsOn = () => flightAlertsEnabled(process.env);

export interface FlightCardView {
  id: string;
  number: string;
  /** Raw normalized number (e.g. for the compensation form). */
  code: string;
  date: string;
  dateText: string;
  state: FlightDisplayState;
  stateText: string;
  attention: boolean;
  from: string | null;
  to: string | null;
  /** Scheduled local times ("10:00"). */
  depTime: string | null;
  arrTime: string | null;
  /** New local times when they differ from the schedule. */
  depNewTime: string | null;
  arrNewTime: string | null;
  /** "+1 gün" for an arrival on a later local day. */
  dayShift: string | null;
  terminal: string | null;
  gate: string | null;
  /** Extra lines: diversion, codeshare, legs. */
  lines: string[];
  /** Explanation for pending / unknown / cancelled. */
  note: string | null;
  compensationHref: string | null;
  updatedText: string;
  mock: boolean;
  delayThreshold: number;
  fromBooking: boolean;
}

export interface SegmentView {
  flight: string;
  from: string;
  to: string;
  day: string;
  depTime: string;
  arrTime: string;
}

export interface BookingChangeView {
  id: string;
  bookingId: string;
  kind: 'schedule_change' | 'cancellation';
  title: string;
  statusText: string;
  resolved: boolean;
  detectedText: string;
  removed: SegmentView[];
  added: SegmentView[];
  supportHref: string | null;
  bookingHref: string;
}

export function flightCardView(f: FlightRecord, locale: Locale, now = new Date()): FlightCardView {
  const t = getMessages(locale).flightAlerts;
  const s = f.status;
  const state = flightDisplayState(s, f.delayThreshold);
  const delay = s?.departureDelayMinutes ?? 0;
  const stateText = format(t.state[state], { minutes: delay });
  const depTime = localClock(s?.departure.scheduled ?? null);
  const arrTime = localClock(s?.arrival.scheduled ?? null);
  const depEst = localClock(s?.departure.actual ?? s?.departure.estimated ?? null);
  const arrEst = localClock(s?.arrival.actual ?? s?.arrival.estimated ?? null);
  const shift = s
    ? arrivalDayShift(
        s.departure.scheduled,
        s.arrival.actual ?? s.arrival.estimated ?? s.arrival.scheduled,
      )
    : 0;
  const lines: string[] = [];
  if (s?.state === 'diverted')
    lines.push(s.divertedTo ? format(t.divertedTo, { airport: s.divertedTo }) : t.state.diverted);
  if (s?.operatingFlight)
    lines.push(format(t.operatedBy, { airline: displayFlightNumber(s.operatingFlight) }));
  else if (s?.codeshare) lines.push(t.codeshare);
  if (s && s.legs > 1) lines.push(format(t.legs, { count: s.legs }));
  const note =
    state === 'pending'
      ? t.pendingText
      : state === 'unknown'
        ? t.unknownText
        : state === 'cancelled'
          ? t.cancelledText
          : null;
  const offer = s ? compensationOffer(s) : null;
  return {
    id: f.id,
    number: displayFlightNumber(f.flightNumber),
    code: f.flightNumber,
    date: f.date,
    dateText: flightDay(locale, f.date),
    state,
    stateText,
    attention: ATTENTION_STATES.has(state),
    from: s?.departure.airport ?? null,
    to: s?.arrival.airport ?? null,
    depTime,
    arrTime,
    depNewTime: depEst && depEst !== depTime && state !== 'cancelled' ? depEst : null,
    arrNewTime: arrEst && arrEst !== arrTime && state !== 'cancelled' ? arrEst : null,
    dayShift: shift > 0 ? format(t.nextDay, { days: shift }) : null,
    terminal: s?.departure.terminal ?? null,
    gate: s?.departure.gate ?? null,
    lines,
    note,
    compensationHref: offer ? compensationPath(locale, offer) : null,
    updatedText: f.checkedAt
      ? format(t.updated, { time: formatTimeAgo(locale, f.checkedAt, now) })
      : t.notUpdated,
    mock: s ? s.provider === 'mock' : (process.env.FLIGHT_STATUS_PROVIDER || 'mock') === 'mock',
    delayThreshold: f.delayThreshold,
    fromBooking: f.bookingId !== null,
  };
}

const segView = (slices: OfferSlice[]): SegmentView[] =>
  slices.flatMap((s) =>
    s.segments.map((g) => ({
      flight: displayFlightNumber(g.flightNumber),
      from: g.from,
      to: g.to,
      day: g.departAt.slice(0, 10),
      depTime: g.departAt.slice(11, 16),
      arrTime: g.arriveAt.slice(11, 16),
    })),
  );

export function bookingChangeView(
  c: BookingChangeRecord,
  locale: Locale,
  bookingRef: string | null,
): BookingChangeView {
  const b = getMessages(locale).flightAlerts.booking;
  const email = legalInfo().email;
  const removed = segView(c.removed).map((x) => ({ ...x, day: flightDay(locale, x.day) }));
  const added = segView(c.added).map((x) => ({ ...x, day: flightDay(locale, x.day) }));
  return {
    id: c.id,
    bookingId: c.bookingId,
    kind: c.kind,
    title: c.kind === 'cancellation' ? b.cancelTitle : b.changeTitle,
    statusText: c.actionTaken ? b.resolved[c.actionTaken] : b.open,
    resolved: c.actionTaken !== null,
    detectedText: format(b.detected, {
      date: flightDay(locale, c.detectedAt.toISOString().slice(0, 10)),
    }),
    removed,
    added,
    supportHref: email
      ? `mailto:${email}?subject=${encodeURIComponent(format(b.supportSubject, { ref: bookingRef ?? '' }))}`
      : null,
    bookingHref: `/${locale}/bookings/${c.bookingId}#changes`,
  };
}

export interface TripFlightsView {
  enabled: boolean;
  flights: FlightCardView[];
  changes: BookingChangeView[];
  headline: string;
  attention: boolean;
  count: number;
  limit: number;
  window: { min: string; max: string };
  thresholds: readonly number[];
  defaultThreshold: number;
}

/** The trip's tracked flights and the changes on bookings that belong to the trip. */
export async function loadTripFlights(
  userId: string,
  trip: {
    id: string;
    startDate: string;
    endDate: string;
    originAirport: string;
    destinationCode: string;
  },
  locale: Locale,
): Promise<TripFlightsView> {
  const t = getMessages(locale).flightAlerts;
  const window = flightDateWindow(trip.startDate, trip.endDate);
  const base = {
    limit: MAX_FLIGHTS_PER_TRIP,
    window,
    thresholds: DELAY_THRESHOLDS,
    defaultThreshold: defaultDelayThreshold(),
  };
  if (!flightAlertsOn())
    return {
      ...base,
      enabled: false,
      flights: [],
      changes: [],
      headline: '',
      attention: false,
      count: 0,
    };
  const db = getPrisma();
  const records = await flightRepo.listTripFlights(db, userId, trip.id);
  const flights = records.map((f) => flightCardView(f, locale));
  const bookings = await db.booking.findMany({
    where: {
      userId,
      departAt: {
        gte: new Date(`${window.min}T00:00:00Z`),
        lte: new Date(`${window.max}T23:59:59Z`),
      },
    },
    select: { id: true, origin: true, destination: true, departAt: true, bookingRef: true },
  });
  const mine = bookings.filter((b) =>
    matchBookingToTrip(
      {
        departDay: b.departAt.toISOString().slice(0, 10),
        origin: b.origin,
        destination: b.destination,
      },
      [trip],
    ),
  );
  const changes = (
    await flightRepo.changesForBookings(
      db,
      userId,
      mine.map((b) => b.id),
    )
  ).map((c) => bookingChangeView(c, locale, null));
  const open = changes.find((c) => !c.resolved);
  const hot = flights.find((f) => f.attention);
  const headline = open
    ? t.bookingChangeRow
    : hot
      ? `${hot.number} · ${hot.stateText}`
      : flights.length === 1 && flights[0]
        ? `${flights[0].number} · ${flights[0].stateText}`
        : flights.length > 1
          ? plural(locale, t.rowCount, flights.length)
          : t.rowAdd;
  return {
    ...base,
    enabled: true,
    flights,
    changes,
    headline,
    attention: !!open || !!hot,
    count: flights.length,
  };
}

/** JSON for `/api/v1` (the phone app shows these texts as they are). */
export function tripFlightsJson(v: TripFlightsView) {
  return {
    enabled: v.enabled,
    flights: v.flights,
    bookingChanges: v.changes,
    headline: v.headline,
    attention: v.attention,
    count: v.count,
    limit: v.limit,
    window: v.window,
    thresholds: v.thresholds,
    defaultThreshold: v.defaultThreshold,
  };
}

export type AddFlightResult =
  | { ok: true; flight: FlightCardView }
  | { ok: false; status: number; error: string; errors?: Record<string, string>; limit?: number };

/** Adds a flight to the owner's trip (web action and API share this). */
export async function addTripFlight(
  userId: string,
  tripId: string,
  raw: { flightNumber?: unknown; date?: unknown; delayThreshold?: unknown },
  locale: Locale,
): Promise<AddFlightResult> {
  if (!flightAlertsOn()) return { ok: false, status: 404, error: 'disabled' };
  const db = getPrisma();
  const trip = await tripRepo.getTrip(db, userId, tripId);
  if (!trip) return { ok: false, status: 404, error: 'not_found' };
  const window = flightDateWindow(isoDay(trip.startDate), isoDay(trip.endDate));
  const parsed = parseFlightInput(raw, window, defaultDelayThreshold());
  if (!parsed.ok) return { ok: false, status: 400, error: 'invalid', errors: parsed.errors };
  try {
    const r = await flightRepo.addFlight(db, userId, { tripId, bookingId: null, ...parsed.data });
    return { ok: true, flight: flightCardView(r.flight, locale) };
  } catch (e) {
    if (e instanceof FlightAlertError)
      return e.code === 'duplicate'
        ? { ok: false, status: 409, error: 'duplicate' }
        : { ok: false, status: 403, error: 'flight_limit', limit: e.limit };
    throw e;
  }
}

/** "Canlı statusu izlə" on a booking: every segment, linked to the matching trip. Idempotent. */
export async function trackBookingFlights(userId: string, bookingId: string) {
  if (!flightAlertsOn()) return { ok: false as const, error: 'disabled' };
  const db = getPrisma();
  const b = await db.booking.findFirst({ where: { id: bookingId, userId } });
  if (!b) return { ok: false as const, error: 'not_found' };
  const trips = await db.trip.findMany({
    where: { userId },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      originAirport: true,
      destinationCode: true,
    },
  });
  const trip = matchBookingToTrip(
    {
      departDay: b.departAt.toISOString().slice(0, 10),
      origin: b.origin,
      destination: b.destination,
    },
    trips.map((x) => ({ ...x, startDate: isoDay(x.startDate), endDate: isoDay(x.endDate) })),
  );
  const slices = b.itinerary as unknown as OfferSlice[];
  let added = 0;
  for (const g of slices.flatMap((s) => s.segments)) {
    const number = normalizeFlightNumber(g.flightNumber);
    if (!number || !/^\d{4}-\d{2}-\d{2}/.test(g.departAt)) continue;
    try {
      const r = await flightRepo.addFlight(db, userId, {
        tripId: trip?.id ?? null,
        bookingId,
        flightNumber: number,
        date: g.departAt.slice(0, 10),
        delayThreshold: defaultDelayThreshold(),
      });
      if (r.created) added++;
    } catch (e) {
      if (e instanceof FlightAlertError && e.code === 'duplicate') continue;
      if (e instanceof FlightAlertError)
        return { ok: false as const, error: e.code, limit: e.limit };
      throw e;
    }
  }
  return { ok: true as const, added };
}
