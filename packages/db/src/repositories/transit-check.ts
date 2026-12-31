import {
  DESTINATION_AIRPORTS,
  arrivalOptionsOf,
  departureAirportOf,
  legsFromAirports,
  legsFromSlices,
  type PublicTransitRule,
  type TransitContext,
  type TransitLeg,
  type VisaType,
} from '@travelapp/core';
import type { OfferSlice } from '@travelapp/core/booking';
import { findAirport } from '@travelapp/core/compensation';
import type { PrismaClient } from '../generated/prisma/client';
import { listTripFlights } from './flights';

type Db = PrismaClient;

/**
 * Shared by the web app and the worker: what the pure transit engine needs from the database
 * (Schengen members from CountryGroup data, the passport's visa rules, airport countries and
 * time zones) and the legs of a trip. Published rules are passed in (the web caches them).
 */
export interface TransitStatic {
  schengen: Set<string>;
  tz: Map<string, string>;
  country: Map<string, string>;
}

export async function loadTransitStatic(db: Db): Promise<TransitStatic> {
  const [members, airports] = await Promise.all([
    db.countryGroupMember.findMany({
      where: { groupCode: 'SCHENGEN' },
      select: { countryCode: true },
    }),
    db.airport.findMany({ select: { code: true, timeZone: true, countryCode: true } }),
  ]);
  return {
    schengen: new Set(members.map((m) => m.countryCode)),
    tz: new Map(airports.map((a) => [a.code, a.timeZone])),
    country: new Map(airports.map((a) => [a.code, a.countryCode])),
  };
}

export async function passportVisaTypes(db: Db, passport: string) {
  return db.visaRule.findMany({
    where: { passportCountryCode: passport },
    select: { destinationCode: true, type: true },
  });
}

export function transitContextOf(
  rules: readonly PublicTransitRule[],
  s: TransitStatic,
  visas: readonly { destinationCode: string; type: VisaType }[],
): TransitContext {
  const byDest = new Map(visas.map((v) => [v.destinationCode, v.type]));
  return {
    rules: [...rules],
    airportCountry: (c) => s.country.get(c) ?? findAirport(c)?.country ?? null,
    airportTimeZone: (c) => s.tz.get(c) ?? null,
    schengen: s.schengen,
    visaType: (c) => byDest.get(c) ?? null,
  };
}

export interface TripLegSource {
  id: string;
  userId: string;
  originAirport: string;
  arrivalAirport: string | null;
  destinationCode: string;
  /** YYYY-MM-DD */
  startDate: string;
  endDate: string;
  transitAirports: string[];
}

async function sameCity(db: Db, a: string, b: string) {
  if (a === b) return true;
  const rows = await db.airport.findMany({
    where: { code: { in: [a, b] } },
    select: { code: true, cityCode: true },
  });
  const x = rows.find((r) => r.code === a)?.cityCode;
  const y = rows.find((r) => r.code === b)?.cityCode;
  return !!x && x === y;
}

/**
 * Legs of a trip: from its Bookings (one ticket each), else tracked flights (consecutive
 * flights where the next leaves the same airport or city ≤ 48 h later; ticket = the booking
 * or unknown), else the picked change airports (no times, ticketing unknown).
 */
export async function tripTransitLegs(db: Db, trip: TripLegSource): Promise<TransitLeg[][]> {
  const from = new Date(`${trip.startDate}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 2);
  const to = new Date(`${trip.endDate}T23:59:59Z`);
  to.setUTCDate(to.getUTCDate() + 2);
  const bookings = await db.booking.findMany({
    where: { userId: trip.userId, departAt: { gte: from, lte: to } },
    select: { id: true, itinerary: true, origin: true, destination: true },
    orderBy: { departAt: 'asc' },
  });
  const destCountry = (c: string) => findAirport(c)?.country ?? null;
  const slices: TransitLeg[][] = [];
  for (const b of bookings) {
    if (b.origin !== trip.originAirport && destCountry(b.destination) !== trip.destinationCode)
      continue;
    const it = b.itinerary as unknown as OfferSlice[];
    if (Array.isArray(it)) slices.push(...legsFromSlices(it, b.id));
  }
  if (slices.some((s) => s.length > 1)) return slices;

  const flights = (await listTripFlights(db, trip.userId, trip.id))
    .flatMap((f) => {
      const d = f.status?.departure;
      const a = f.status?.arrival;
      if (!d?.airport || !a?.airport) return [];
      const leg: TransitLeg = {
        from: d.airport,
        to: a.airport,
        departAt: d.scheduled ?? undefined,
        arriveAt: a.scheduled ?? undefined,
        fromTerminal: d.terminal ?? undefined,
        toTerminal: a.terminal ?? undefined,
        ticket: f.bookingId ?? undefined,
      };
      return [leg];
    })
    .sort((x, y) => (x.departAt ?? '').localeCompare(y.departAt ?? ''));
  if (flights.length > 1) {
    const out: TransitLeg[][] = [];
    let cur: TransitLeg[] = [];
    for (const f of flights) {
      const prev = cur[cur.length - 1];
      const gapOk =
        prev?.arriveAt && f.departAt
          ? Date.parse(f.departAt) - Date.parse(prev.arriveAt) <= 48 * 3600_000
          : false;
      if (prev && gapOk && (await sameCity(db, prev.to, f.from))) cur.push(f);
      else {
        if (cur.length) out.push(cur);
        cur = [f];
      }
    }
    if (cur.length) out.push(cur);
    if (out.some((s) => s.length > 1)) return out;
  }

  if (!trip.transitAirports.length) return [];
  // Without a picked arrival airport any airport of the destination country stands in (only
  // its country matters to the engine).
  const arrival =
    trip.arrivalAirport ??
    arrivalOptionsOf(trip.destinationCode)[0] ??
    DESTINATION_AIRPORTS[trip.destinationCode];
  return arrival
    ? legsFromAirports([departureAirportOf(trip.originAirport), ...trip.transitAirports, arrival])
    : [];
}
