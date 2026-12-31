import {
  DESTINATION_AIRPORTS,
  tripLength,
  SEARCH_CURRENCY,
  type TripInput,
  type TripReminderKind,
  type TripSettings,
  deserializeHeldVisas,
  serializeHeldVisas,
  type HeldVisas,
} from '@travelapp/core';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient, Trip } from '../generated/prisma/client';
import { moveOutOfRange } from './day-plan';

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** Over the plan's upcoming-trip limit (free 3, Premium 30). */
export class TripLimitError extends Error {
  constructor(readonly limit: number) {
    super(`At most ${limit} upcoming trips`);
  }
}

/** A trip with its notes and held transit visas (JSON) decrypted. */
export type TripRecord = Omit<Trip, 'notes' | 'transitHeldVisas'> & {
  notes: string | null;
  transitHeldVisas: string | null;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

function decrypt(t: Trip): TripRecord {
  const c = fieldCipher();
  return {
    ...t,
    notes: c.decryptNullable(t.notes),
    transitHeldVisas: c.decryptNullable(t.transitHeldVisas),
  };
}

const encryptNotes = (notes: string | null) => (notes ? fieldCipher().encrypt(notes) : null);

/** The user's airport picks (airport guide): IATA codes only. */
export interface TripAirportPicks {
  arrivalAirport: string | null;
  transitAirports: string[];
}

/** Keeps only codes of airports that still exist (a deleted airport goes on the next save). */
async function existingPicks(db: Tx, picks: TripAirportPicks): Promise<TripAirportPicks> {
  const codes = [...picks.transitAirports, ...(picks.arrivalAirport ? [picks.arrivalAirport] : [])];
  if (codes.length === 0) return picks;
  const rows = await db.airport.findMany({
    where: { code: { in: codes } },
    select: { code: true },
  });
  const known = new Set(rows.map((r) => r.code));
  return {
    arrivalAirport:
      picks.arrivalAirport && known.has(picks.arrivalAirport) ? picks.arrivalAirport : null,
    transitAirports: picks.transitAirports.filter((c) => known.has(c)),
  };
}

function tripData(input: TripInput) {
  return {
    destinationCode: input.destinationCode,
    originAirport: input.originAirport,
    startDate: day(input.startDate),
    endDate: day(input.endDate),
    travelers: input.travelers,
    style: input.style,
    flightUrl: input.flightUrl,
    hotelUrl: input.hotelUrl,
    savedPriceCents: input.savedPriceCents,
    savedHotelCents: input.savedHotelCents,
    savedCurrency: input.savedCurrency,
    notes: encryptNotes(input.notes),
  };
}

/** Trips whose last day is today or later (they count toward the plan limit). */
export function countUpcomingTrips(db: Db, userId: string, today: string, exceptId?: string) {
  return db.trip.count({
    where: { userId, endDate: { gte: day(today) }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
}

/** Creates a trip; refused with `TripLimitError` when the upcoming limit is reached. */
export async function createTrip(
  db: Db,
  userId: string,
  input: TripInput,
  opts: { today: string; limit: number; airports?: TripAirportPicks },
): Promise<TripRecord> {
  const created = await db.$transaction(async (tx) => {
    if (input.endDate >= opts.today) {
      const upcoming = await tx.trip.count({
        where: { userId, endDate: { gte: day(opts.today) } },
      });
      if (upcoming >= opts.limit) throw new TripLimitError(opts.limit);
    }
    const picks = opts.airports ? await existingPicks(tx, opts.airports) : {};
    const trip = await tx.trip.create({ data: { userId, ...tripData(input), ...picks } });
    await syncTripPriceAlert(tx, trip, opts.today);
    return trip;
  });
  return decrypt(created);
}

/** Upcoming first (soonest start), then past trips (most recent first). Notes are decrypted. */
export async function listTrips(db: Db, userId: string, today: string) {
  const [upcoming, past] = await Promise.all([
    db.trip.findMany({
      where: { userId, endDate: { gte: day(today) } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
    }),
    db.trip.findMany({
      where: { userId, endDate: { lt: day(today) } },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    }),
  ]);
  return { upcoming: upcoming.map(decrypt), past: past.map(decrypt) };
}

/** The owner's trip, or null (another user's id reads as not found). */
export async function getTrip(db: Db, userId: string, id: string): Promise<TripRecord | null> {
  const t = await db.trip.findFirst({ where: { id, userId } });
  return t ? decrypt(t) : null;
}

/**
 * Edits a trip (owner only; null when not found). Moving a past trip back into the future
 * counts against the limit like a new one.
 */
export async function updateTrip(
  db: Db,
  userId: string,
  id: string,
  input: TripInput,
  opts: { today: string; limit: number; airports?: TripAirportPicks },
): Promise<TripRecord | null> {
  const updated = await db.$transaction(async (tx) => {
    const current = await tx.trip.findFirst({ where: { id, userId } });
    if (!current) return null;
    if (input.endDate >= opts.today) {
      const others = await tx.trip.count({
        where: { userId, endDate: { gte: day(opts.today) }, id: { not: id } },
      });
      if (others >= opts.limit) throw new TripLimitError(opts.limit);
    }
    // Picks not sent keep their value, minus airports an admin deleted since.
    const picks = await existingPicks(
      tx,
      opts.airports ?? {
        arrivalAirport: current.arrivalAirport,
        transitAirports: current.transitAirports,
      },
    );
    const trip = await tx.trip.update({ where: { id }, data: { ...tripData(input), ...picks } });
    await syncTripPriceAlert(tx, trip, opts.today);
    // Gün-gün plan: a shorter trip moves items of the lost days to Plansız (never deleted).
    await moveOutOfRange(tx, id, tripLength(input.startDate, input.endDate).days);
    return trip;
  });
  return updated ? decrypt(updated) : null;
}

/** Saves the trip page switches (flight bought, hotel booked, reminders). */
export async function updateTripSettings(
  db: Db,
  userId: string,
  id: string,
  settings: TripSettings,
  today = new Date().toISOString().slice(0, 10),
): Promise<TripRecord | null> {
  const updated = await db.$transaction(async (tx) => {
    const { count } = await tx.trip.updateMany({ where: { id, userId }, data: settings });
    if (count === 0) return null;
    const trip = await tx.trip.findUniqueOrThrow({ where: { id } });
    // "Flight bought" or the price switch takes effect at once on the hidden price watch.
    await syncTripPriceAlert(tx, trip, today);
    return trip;
  });
  return updated ? decrypt(updated) : null;
}

/** Saves only the airport picks (mobile "Hava limanları" screen). */
export async function setTripAirports(db: Db, userId: string, id: string, picks: TripAirportPicks) {
  return db.$transaction(async (tx) => {
    const data = await existingPicks(tx, picks);
    const { count } = await tx.trip.updateMany({ where: { id, userId }, data });
    return count > 0;
  });
}

/** Replaces the notes (encrypted; null or empty clears them). */
export async function setTripNotes(db: Db, userId: string, id: string, notes: string | null) {
  const { count } = await db.trip.updateMany({
    where: { id, userId },
    data: { notes: encryptNotes(notes) },
  });
  return count > 0;
}

/**
 * Tranzit: the visas / residence permits the traveller holds for this trip (country codes only,
 * AES-GCM). null clears the answer ("not asked").
 */
/** Held visas of a raw trip row (encrypted JSON) for the worker's transit reminder. */
export const decryptHeldVisas = (enc: string | null): HeldVisas | null =>
  deserializeHeldVisas(fieldCipher().decryptNullable(enc));

export async function setTripHeldVisas(
  db: Db,
  userId: string,
  id: string,
  value: HeldVisas | null,
) {
  const { count } = await db.trip.updateMany({
    where: { id, userId },
    data: { transitHeldVisas: value ? fieldCipher().encrypt(serializeHeldVisas(value)) : null },
  });
  return count > 0;
}

/** Deletes a trip with its hidden price watch and reminder log (cascade). */
export async function deleteTrip(db: Db, userId: string, id: string) {
  const { count } = await db.trip.deleteMany({ where: { id, userId } });
  return count > 0;
}

/** Ids of the user's trips by "destination|start|end", for "Saved" states on cards. */
export async function savedTripKeys(db: Db, userId: string, today: string) {
  const rows = await db.trip.findMany({
    where: { userId, endDate: { gte: day(today) } },
    select: { id: true, destinationCode: true, startDate: true, endDate: true },
  });
  return new Map(rows.map((r) => [tripKey(r.destinationCode, r.startDate, r.endDate), r.id]));
}

export function tripKey(destinationCode: string, start: Date | string, end: Date | string) {
  const iso = (d: Date | string) => (typeof d === 'string' ? d : d.toISOString().slice(0, 10));
  return `${destinationCode}|${iso(start)}|${iso(end)}`;
}

// ---------- Hidden price watch (price updates every 3–4 days) ----------

const iso = (d: Date) => d.toISOString().slice(0, 10);
const nightsOf = (t: Pick<Trip, 'startDate' | 'endDate'>) =>
  Math.max(0, Math.round((t.endDate.getTime() - t.startDate.getTime()) / 86_400_000));

/** Should the trip's price watch run (price switch on, flight not bought, not departed yet)? */
export function tripPriceWatchActive(
  t: Pick<Trip, 'remindPrice' | 'flightBought' | 'startDate'>,
  today: string,
) {
  return t.remindPrice && !t.flightBought && iso(t.startDate) > today;
}

/**
 * Keeps the trip's hidden `PriceAlert` in step with the trip: created when the price reminder
 * is wanted, updated with the route and dates, paused when the flight is bought, the switch is
 * off or the trip has started. A changed route or date starts its price history afresh, so the
 * next update gives the current price only. Deleted with the trip (cascade). It is not listed
 * on /alerts and does not count toward the alert limit (`tripId` is set).
 */
export async function syncTripPriceAlert(db: Tx, trip: Trip, today: string) {
  const existing = await db.priceAlert.findUnique({ where: { tripId: trip.id } });
  const destination = DESTINATION_AIRPORTS[trip.destinationCode];
  if (!destination || destination === trip.originAirport) {
    if (existing) await db.priceAlert.delete({ where: { id: existing.id } });
    return null;
  }
  const active = tripPriceWatchActive(trip, today);
  const route = {
    origin: trip.originAirport,
    destination,
    countryCode: trip.destinationCode,
    departFrom: trip.startDate,
    departTo: trip.startDate,
    nights: nightsOf(trip),
    // "When to buy" switch lives on the trip, so it survives the watch being recreated.
    notifyBuyAdvice: trip.remindBuyAdvice,
  };
  if (!existing) {
    if (!active) return null;
    return db.priceAlert.create({
      data: {
        userId: trip.userId,
        tripId: trip.id,
        ...route,
        maxPriceCents: 0,
        currency: SEARCH_CURRENCY,
        dropPercent: null,
        notifyRise: true,
        channels: ['telegram', 'push', 'email'],
        active,
      },
    });
  }
  const moved =
    existing.origin !== route.origin ||
    existing.destination !== route.destination ||
    iso(existing.departFrom) !== iso(route.departFrom) ||
    existing.nights !== route.nights;
  if (moved) await db.priceSnapshot.deleteMany({ where: { alertId: existing.id } });
  return db.priceAlert.update({
    where: { id: existing.id },
    data: {
      ...route,
      active,
      ...(moved
        ? {
            lastCheckedAt: null,
            lastPriceCents: null,
            lowestPriceCents: null,
            lastNotifiedAt: null,
            lastNotifiedPriceCents: null,
            buyAdviceState: null,
            buyAdviceNotifiedAt: null,
          }
        : {}),
    },
  });
}

// ---------- Worker: reminders ----------

const reminderUser = {
  include: {
    pushSubscriptions: true,
    passports: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
  },
} satisfies Prisma.UserDefaultArgs;

/**
 * Trips that may need a departure, checklist or hotel reminder: departure within `horizonDays`
 * (14) and not today or earlier, with their reminder log. Notes are not loaded.
 */
export function reminderCandidates(db: Db, today: string, horizonDays = 14, limit = 500) {
  const from = day(today);
  const to = new Date(from.getTime() + horizonDays * 86_400_000);
  return db.trip.findMany({
    where: {
      startDate: { gt: from, lte: to },
      user: { deletedAt: null },
      OR: [
        { remindDeparture: true },
        { remindChecklist: true },
        { remindHotel: true, hotelBooked: false },
      ],
    },
    omit: { notes: true },
    orderBy: { startDate: 'asc' },
    take: limit,
    include: { user: reminderUser, reminderLogs: { select: { kind: true, step: true } } },
  });
}

/** Trips whose price update may be due: active price watch, flight not bought, not departed. */
export function priceUpdateCandidates(db: Db, today: string, limit = 500) {
  return db.trip.findMany({
    where: {
      startDate: { gt: day(today) },
      remindPrice: true,
      flightBought: false,
      priceAlert: { is: { active: true } },
      user: { deletedAt: null },
    },
    omit: { notes: true },
    orderBy: { startDate: 'asc' },
    take: limit,
    include: {
      user: reminderUser,
      priceAlert: true,
      reminderLogs: { where: { kind: 'price' }, orderBy: { sentAt: 'desc' }, take: 1 },
    },
  });
}

/**
 * Claims a reminder step before it is sent: true only for the first caller, so a second run (or
 * a parallel worker) never sends the same step twice.
 */
export async function claimTripReminder(
  db: Db,
  tripId: string,
  kind: TripReminderKind,
  step: string,
  at = new Date(),
) {
  const { count } = await db.tripReminderLog.createMany({
    data: [{ tripId, kind, step, sentAt: at }],
    skipDuplicates: true,
  });
  return count === 1;
}

/** Pauses price watches of trips that have started (the alert pipeline never checks them). */
export async function pauseStartedTripWatches(db: Db, today: string) {
  const { count } = await db.priceAlert.updateMany({
    where: { active: true, trip: { is: { startDate: { lte: day(today) } } } },
    data: { active: false },
  });
  return count;
}
