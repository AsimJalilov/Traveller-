import { createHash } from 'node:crypto';
import {
  MAX_ACTIVE_FLIGHTS,
  MAX_FLIGHTS_PER_TRIP,
  nextFlightCheck,
  type LiveFlightStatus,
} from '@travelapp/core';
import type { AirlineChange } from '@travelapp/core/booking';
import type { OfferSlice } from '@travelapp/core/booking';
import { fieldCipher } from '../crypto';
import type { PrismaClient, TrackedFlight } from '../generated/prisma/client';

type Db = PrismaClient;

/**
 * Canlı uçuş bildirişləri (spec docs/specs/2026-12-31-flight-alerts.md). Flight number, date
 * and the last status are encrypted at field level; one row per user + flight + date via a
 * blind index. Booking changes (Duffel) are stored encrypted and never acted on.
 */

export type FlightAlertErrorCode = 'duplicate' | 'flight_limit' | 'not_found';
export class FlightAlertError extends Error {
  constructor(
    readonly code: FlightAlertErrorCode,
    readonly limit?: number,
  ) {
    super(code);
  }
}

export const flightKey = (userId: string, number: string, date: string) =>
  fieldCipher().blindIndex(`flight:${userId}:${number}:${date}`);

export const valueHash = (value: string) => createHash('sha256').update(value).digest('hex');

export interface StoredFlightStatus {
  status: LiveFlightStatus | null;
  notifiedDelay: number | null;
}

export interface FlightRecord {
  id: string;
  userId: string;
  tripId: string | null;
  bookingId: string | null;
  flightNumber: string;
  date: string;
  delayThreshold: number;
  state: string;
  status: LiveFlightStatus | null;
  notifiedDelay: number | null;
  checkedAt: Date | null;
  nextCheckAt: Date | null;
  doneAt: Date | null;
  failures: number;
  createdAt: Date;
}

function readData(stored: string | null): StoredFlightStatus {
  if (!stored) return { status: null, notifiedDelay: null };
  try {
    const v = JSON.parse(fieldCipher().decrypt(stored)) as Partial<StoredFlightStatus>;
    return { status: v.status ?? null, notifiedDelay: v.notifiedDelay ?? null };
  } catch {
    return { status: null, notifiedDelay: null };
  }
}

export function decryptFlight(row: TrackedFlight): FlightRecord {
  const c = fieldCipher();
  const d = readData(row.statusData);
  return {
    id: row.id,
    userId: row.userId,
    tripId: row.tripId,
    bookingId: row.bookingId,
    flightNumber: c.decrypt(row.flightNumber),
    date: c.decrypt(row.flightDate),
    delayThreshold: row.delayThreshold,
    state: row.state,
    status: d.status,
    notifiedDelay: d.notifiedDelay,
    checkedAt: row.checkedAt,
    nextCheckAt: row.nextCheckAt,
    doneAt: row.doneAt,
    failures: row.failures,
    createdAt: row.createdAt,
  };
}

const sortFlights = (a: FlightRecord, b: FlightRecord) =>
  a.date.localeCompare(b.date) ||
  (a.status?.departure.scheduled ?? '').localeCompare(b.status?.departure.scheduled ?? '') ||
  a.createdAt.getTime() - b.createdAt.getTime();

export async function listTripFlights(db: Db, userId: string, tripId: string) {
  const rows = await db.trackedFlight.findMany({ where: { userId, tripId } });
  return rows.map(decryptFlight).sort(sortFlights);
}

export async function listBookingFlights(db: Db, userId: string, bookingId: string) {
  const rows = await db.trackedFlight.findMany({ where: { userId, bookingId } });
  return rows.map(decryptFlight).sort(sortFlights);
}

/** Counts used for the trip row (no decryption needed). */
export function tripFlightCount(db: Db, userId: string, tripId: string) {
  return db.trackedFlight.count({ where: { userId, tripId } });
}

export async function getFlight(db: Db, userId: string, id: string) {
  const row = await db.trackedFlight.findFirst({ where: { id, userId } });
  return row ? decryptFlight(row) : null;
}

/**
 * Adds a tracked flight. Limits: 6 per trip, 20 not yet finished per user. Throws
 * FlightAlertError duplicate / flight_limit.
 */
export async function addFlight(
  db: Db,
  userId: string,
  i: {
    tripId: string | null;
    bookingId: string | null;
    flightNumber: string;
    date: string;
    delayThreshold: number;
  },
  now: Date = new Date(),
) {
  const key = flightKey(userId, i.flightNumber, i.date);
  return db.$transaction(async (tx) => {
    const existing = await tx.trackedFlight.findUnique({
      where: { userId_flightKey: { userId, flightKey: key } },
    });
    if (existing) {
      // Same flight tracked from a booking and added to a trip (or the reverse): link both.
      if ((i.tripId && !existing.tripId) || (i.bookingId && !existing.bookingId)) {
        const updated = await tx.trackedFlight.update({
          where: { id: existing.id },
          data: {
            tripId: existing.tripId ?? i.tripId,
            bookingId: existing.bookingId ?? i.bookingId,
          },
        });
        return { flight: decryptFlight(updated), created: false };
      }
      throw new FlightAlertError('duplicate');
    }
    if (i.tripId) {
      const onTrip = await tx.trackedFlight.count({ where: { userId, tripId: i.tripId } });
      if (onTrip >= MAX_FLIGHTS_PER_TRIP)
        throw new FlightAlertError('flight_limit', MAX_FLIGHTS_PER_TRIP);
    }
    const active = await tx.trackedFlight.count({ where: { userId, doneAt: null } });
    if (active >= MAX_ACTIVE_FLIGHTS)
      throw new FlightAlertError('flight_limit', MAX_ACTIVE_FLIGHTS);
    const c = fieldCipher();
    const row = await tx.trackedFlight.create({
      data: {
        userId,
        tripId: i.tripId,
        bookingId: i.bookingId,
        flightNumber: c.encrypt(i.flightNumber),
        flightDate: c.encrypt(i.date),
        flightKey: key,
        delayThreshold: i.delayThreshold,
        nextCheckAt: nextFlightCheck({ date: i.date, status: null }, now) ?? now,
      },
    });
    return { flight: decryptFlight(row), created: true };
  });
}

export async function removeFlight(db: Db, userId: string, id: string) {
  const r = await db.trackedFlight.deleteMany({ where: { id, userId } });
  return r.count > 0;
}

export async function setDelayThreshold(db: Db, userId: string, id: string, threshold: number) {
  const r = await db.trackedFlight.updateMany({
    where: { id, userId },
    data: { delayThreshold: threshold },
  });
  return r.count > 0;
}

/** Flights whose next check is due, oldest first (worker). */
export async function dueFlights(db: Db, now: Date, take = 100, onlyUserIds?: string[]) {
  const rows = await db.trackedFlight.findMany({
    where: {
      doneAt: null,
      nextCheckAt: { lte: now },
      ...(onlyUserIds ? { userId: { in: onlyUserIds } } : {}),
    },
    orderBy: { nextCheckAt: 'asc' },
    take,
  });
  return rows.map(decryptFlight);
}

export function saveFlightCheck(
  db: Db,
  id: string,
  i: {
    state: string;
    data: StoredFlightStatus;
    checkedAt: Date | null;
    nextCheckAt: Date | null;
    done: boolean;
    failures: number;
    now: Date;
  },
) {
  return db.trackedFlight.update({
    where: { id },
    data: {
      state: i.state,
      statusData: fieldCipher().encrypt(JSON.stringify(i.data)),
      checkedAt: i.checkedAt ?? undefined,
      nextCheckAt: i.nextCheckAt,
      doneAt: i.done ? i.now : null,
      failures: i.failures,
    },
  });
}

/** Only reschedules (provider error or daily cap): keeps the stored status. */
export function rescheduleFlight(
  db: Db,
  id: string,
  nextCheckAt: Date | null,
  failures: number,
  now: Date,
) {
  return db.trackedFlight.update({
    where: { id },
    data: { nextCheckAt, failures, ...(nextCheckAt === null ? { doneAt: now } : {}) },
  });
}

/** Claims a notice once (false when it was already sent). The value is stored only as a hash. */
export async function claimFlightAlert(db: Db, flightId: string, kind: string, value: string) {
  try {
    await db.flightAlertLog.create({ data: { flightId, kind, valueHash: valueHash(value) } });
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return false;
    throw e;
  }
}

export function markFlightAlertDelivered(db: Db, flightId: string, kind: string, value: string) {
  return db.flightAlertLog.updateMany({
    where: { flightId, kind, valueHash: valueHash(value) },
    data: { delivered: true },
  });
}

// ---------- Booking changes ----------

export interface BookingChangeData {
  removed: OfferSlice[];
  added: OfferSlice[];
}

export interface BookingChangeRecord {
  id: string;
  bookingId: string;
  changeId: string;
  kind: 'schedule_change' | 'cancellation';
  removed: OfferSlice[];
  added: OfferSlice[];
  actionTaken: 'accepted' | 'cancelled' | 'changed' | null;
  actionTakenAt: Date | null;
  detectedAt: Date;
  source: string;
}

function decryptChange(row: {
  id: string;
  bookingId: string;
  changeId: string;
  kind: string;
  data: string;
  actionTaken: string | null;
  actionTakenAt: Date | null;
  detectedAt: Date;
  source: string;
}): BookingChangeRecord {
  let d: BookingChangeData = { removed: [], added: [] };
  try {
    d = JSON.parse(fieldCipher().decrypt(row.data)) as BookingChangeData;
  } catch {
    /* unreadable: show the change without slices */
  }
  return {
    id: row.id,
    bookingId: row.bookingId,
    changeId: row.changeId,
    kind: row.kind === 'cancellation' ? 'cancellation' : 'schedule_change',
    removed: d.removed ?? [],
    added: d.added ?? [],
    actionTaken:
      row.actionTaken === 'accepted' ||
      row.actionTaken === 'cancelled' ||
      row.actionTaken === 'changed'
        ? row.actionTaken
        : null,
    actionTakenAt: row.actionTakenAt,
    detectedAt: row.detectedAt,
    source: row.source,
  };
}

export function bookingByOrder(db: Db, provider: string, orderId: string) {
  return db.booking.findUnique({
    where: { provider_orderId: { provider, orderId } },
    select: { id: true, userId: true, orderId: true, provider: true, itinerary: true },
  });
}

/**
 * Stores a change once by its provider id; a later read with `action_taken` marks it resolved.
 * Returns whether it is new and whether it was resolved just now.
 */
export async function upsertBookingChange(
  db: Db,
  bookingId: string,
  c: AirlineChange,
  source: 'webhook' | 'poll',
) {
  const existing = await db.bookingChange.findUnique({ where: { changeId: c.id } });
  if (existing) {
    if (existing.bookingId !== bookingId) return { created: false, resolved: false };
    if (c.actionTaken && !existing.actionTaken) {
      await db.bookingChange.update({
        where: { id: existing.id },
        data: {
          actionTaken: c.actionTaken,
          actionTakenAt: c.actionTakenAt ? new Date(c.actionTakenAt) : new Date(),
        },
      });
      return { created: false, resolved: true };
    }
    return { created: false, resolved: false };
  }
  try {
    await db.bookingChange.create({
      data: {
        bookingId,
        changeId: c.id,
        kind: c.kind,
        data: fieldCipher().encrypt(JSON.stringify({ removed: c.removed, added: c.added })),
        actionTaken: c.actionTaken,
        actionTakenAt: c.actionTakenAt ? new Date(c.actionTakenAt) : null,
        source,
        // A change first seen already resolved is not announced as new.
        notifiedAt: c.actionTaken ? new Date() : null,
        resolvedNotifiedAt: c.actionTaken ? new Date() : null,
      },
    });
    return { created: true, resolved: false };
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') return { created: false, resolved: false };
    throw e;
  }
}

export async function changesForBooking(db: Db, userId: string, bookingId: string) {
  const rows = await db.bookingChange.findMany({
    where: { bookingId, booking: { userId } },
    orderBy: { detectedAt: 'desc' },
  });
  return rows.map(decryptChange);
}

export async function changesForBookings(db: Db, userId: string, bookingIds: string[]) {
  if (!bookingIds.length) return [];
  const rows = await db.bookingChange.findMany({
    where: { bookingId: { in: bookingIds }, booking: { userId } },
    orderBy: { detectedAt: 'desc' },
  });
  return rows.map(decryptChange);
}

/** Upcoming bookings whose changes were not re-read for `everyHours` (worker fallback). */
export function bookingsForChangePoll(
  db: Db,
  now: Date,
  everyHours: number,
  take = 50,
  onlyUserIds?: string[],
) {
  return db.booking.findMany({
    where: {
      departAt: { gt: now },
      OR: [
        { changesCheckedAt: null },
        { changesCheckedAt: { lt: new Date(now.getTime() - everyHours * 3_600_000) } },
      ],
      ...(onlyUserIds ? { userId: { in: onlyUserIds } } : {}),
    },
    orderBy: [{ changesCheckedAt: { sort: 'asc', nulls: 'first' } }],
    take,
    select: { id: true, userId: true, orderId: true, provider: true, itinerary: true },
  });
}

export function markChangesChecked(db: Db, bookingId: string, now: Date) {
  return db.booking.update({ where: { id: bookingId }, data: { changesCheckedAt: now } });
}

/** Changes not yet announced (new or newly resolved), with the booking for the message. */
export async function pendingChangeNotices(db: Db, take = 50, onlyUserIds?: string[]) {
  const rows = await db.bookingChange.findMany({
    where: {
      OR: [{ notifiedAt: null }, { actionTaken: { not: null }, resolvedNotifiedAt: null }],
      ...(onlyUserIds ? { booking: { userId: { in: onlyUserIds } } } : {}),
    },
    orderBy: { detectedAt: 'asc' },
    take,
    include: {
      booking: {
        select: { id: true, userId: true, bookingRef: true, origin: true, destination: true },
      },
    },
  });
  return rows.map((r) => ({
    change: decryptChange(r),
    resolvedNotice: r.notifiedAt !== null,
    booking: {
      id: r.booking.id,
      userId: r.booking.userId,
      bookingRef: fieldCipher().decrypt(r.booking.bookingRef),
      origin: r.booking.origin,
      destination: r.booking.destination,
    },
  }));
}

/** Claims the announcement (atomic): false when another run already did. */
export async function claimChangeNotice(db: Db, id: string, resolved: boolean, now: Date) {
  const r = await db.bookingChange.updateMany({
    where: resolved ? { id, resolvedNotifiedAt: null } : { id, notifiedAt: null },
    data: resolved ? { resolvedNotifiedAt: now } : { notifiedAt: now },
  });
  return r.count > 0;
}

// ---------- Export ----------

export async function exportFlights(db: Db, userId: string) {
  const rows = await db.trackedFlight.findMany({
    where: { userId },
    include: { alerts: { select: { kind: true, sentAt: true, delivered: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const changes = await db.bookingChange.findMany({
    where: { booking: { userId } },
    orderBy: { detectedAt: 'asc' },
  });
  return {
    trackedFlights: rows.map((r) => {
      const f = decryptFlight(r);
      return {
        tripId: f.tripId,
        bookingId: f.bookingId,
        flightNumber: f.flightNumber,
        date: f.date,
        delayThreshold: f.delayThreshold,
        state: f.state,
        lastStatus: f.status,
        checkedAt: f.checkedAt,
        finishedAt: f.doneAt,
        createdAt: f.createdAt,
        // Which notices were sent (kind + time); values were never stored.
        noticesSent: r.alerts,
      };
    }),
    bookingChanges: changes.map((c) => {
      const d = decryptChange(c);
      return {
        bookingId: d.bookingId,
        kind: d.kind,
        removed: d.removed,
        added: d.added,
        actionTaken: d.actionTaken,
        actionTakenAt: d.actionTakenAt,
        detectedAt: d.detectedAt,
      };
    }),
  };
}
