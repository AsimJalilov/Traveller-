import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import { addDays, nightsBetween, type Cents } from './money';

export interface FlightQuery {
  origin: string;
  destination: string;
  /** Earliest wanted departure (YYYY-MM-DD). */
  departDate: string;
  /** Wanted return (YYYY-MM-DD). Trip length stays fixed when dates shift. */
  returnDate: string;
  /** Departure may move up to this many days later. */
  flexDays: number;
  currency: string;
}

export interface FlightQuote {
  provider: string;
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string;
  /** Round trip, one adult. */
  pricePerPersonCents: Cents;
  currency: string;
  airline: string | null;
  transfers: number;
  /**
   * Connection airports of the outbound flight when the provider names them (transit check).
   * Travelpayouts does not, so it stays undefined there.
   */
  connectionAirports?: string[];
  /** Partner deep link without the affiliate marker. */
  bookingUrl: string;
}

export interface HotelQuery {
  /** IATA city code of the destination. */
  city: string;
  countryCode: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  currency: string;
}

export interface HotelQuote {
  provider: string;
  name: string;
  stars: number | null;
  totalCents: Cents;
  currency: string;
  bookingUrl: string;
}

/** One month of round trips with a fixed length (fare calendar). */
export interface DayFareQuery {
  origin: string;
  destination: string;
  /** YYYY-MM */
  month: string;
  nights: number;
  currency: string;
}

/** Cheapest known round trip departing on `date` (one adult). */
export interface DayFare {
  date: string;
  returnDate: string;
  pricePerPersonCents: Cents;
  currency: string;
  airline: string | null;
  transfers: number;
  /** Partner deep link without the affiliate marker. */
  bookingUrl: string;
}

export interface FlightProvider {
  readonly name: string;
  /** Cheapest round trip in the window, or null when nothing is known. */
  cheapestRoundTrip(query: FlightQuery): Promise<FlightQuote | null>;
  /**
   * Cheapest round trip of exactly `nights` per departure day of the month, at most one per
   * date, sorted by date. Days without data are left out.
   */
  cheapestByDay(query: DayFareQuery): Promise<DayFare[]>;
}

export interface HotelProvider {
  readonly name: string;
  /** Cheapest stay for all rooms and nights, or null when nothing is known. */
  cheapestStay(query: HotelQuery): Promise<HotelQuote | null>;
  /** Every known stay for all rooms and nights, cheapest first (empty when nothing is known). */
  stays(query: HotelQuery): Promise<HotelQuote[]>;
}

/** Deterministic pseudo-random 0..1 from a string, so mock prices are stable. */
export function stableUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0xffffffff;
}

/** Base round-trip price (USD) from Baku-area origins; unknown routes get a mid value. */
const MOCK_FLIGHT_BASE_USD: Record<string, number> = {
  TBS: 90,
  IST: 160,
  TAS: 210,
  ALA: 260,
  FRU: 280,
  MOW: 230,
  MSQ: 250,
  KIV: 270,
  BEG: 300,
  KUL: 620,
  MLE: 540,
  DPS: 780,
  CMB: 560,
  DXB: 240,
  CAI: 330,
  BER: 340,
  ROM: 320,
  LON: 390,
};

/** Mock connection airports for routes with a transfer (deterministic, by destination). */
export const MOCK_CONNECTIONS: Record<string, string[]> = {
  KUL: ['IST'],
  MLE: ['DXB'],
  DPS: ['DOH'],
  CMB: ['FRA'],
};
const mockConnections = (destination: string) => MOCK_CONNECTIONS[destination] ?? ['IST'];

export const MOCK_BOOKING_HOST = 'https://example.com/mock-booking';

export class MockFlightProvider implements FlightProvider {
  readonly name = 'mock';

  async cheapestRoundTrip(q: FlightQuery): Promise<FlightQuote | null> {
    if (q.origin === q.destination) return null;
    const base = MOCK_FLIGHT_BASE_USD[q.destination] ?? 400;
    let best: FlightQuote | null = null;
    for (let shift = 0; shift <= q.flexDays; shift++) {
      const depart = addDays(q.departDate, shift);
      const ret = addDays(q.returnDate, shift);
      const factor = 0.75 + stableUnit(`${q.origin}-${q.destination}-${depart}`) * 0.6;
      const price = Math.round(base * factor) * 100;
      if (!best || price < best.pricePerPersonCents) {
        best = {
          provider: this.name,
          origin: q.origin,
          destination: q.destination,
          departDate: depart,
          returnDate: ret,
          pricePerPersonCents: price,
          currency: q.currency,
          airline: null,
          transfers: base > 450 ? 1 : 0,
          ...(base > 450 ? { connectionAirports: mockConnections(q.destination) } : {}),
          bookingUrl: `${MOCK_BOOKING_HOST}/flights?from=${q.origin}&to=${q.destination}&depart=${depart}&return=${ret}`,
        };
      }
    }
    return best;
  }

  /** Same day prices as `cheapestRoundTrip`, weekends (Fri–Sun) dearer, ~1 in 6 days empty. */
  async cheapestByDay(q: DayFareQuery): Promise<DayFare[]> {
    if (q.origin === q.destination) return [];
    const base = MOCK_FLIGHT_BASE_USD[q.destination] ?? 400;
    const out: DayFare[] = [];
    for (let date = `${q.month}-01`; date.startsWith(q.month); date = addDays(date, 1)) {
      const route = `${q.origin}-${q.destination}-${date}`;
      if (stableUnit(`${route}-${q.nights}-gap`) < 1 / 6) continue;
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      const weekend = weekday === 5 || weekday === 6 || weekday === 0 ? 1.15 : 1;
      const factor = 0.75 + stableUnit(route) * 0.6;
      const ret = addDays(date, q.nights);
      out.push({
        date,
        returnDate: ret,
        pricePerPersonCents: Math.round(base * factor * weekend) * 100,
        currency: q.currency,
        airline: null,
        transfers: base > 450 ? 1 : 0,
        bookingUrl: `${MOCK_BOOKING_HOST}/flights?from=${q.origin}&to=${q.destination}&depart=${date}&return=${ret}`,
      });
    }
    return out;
  }
}

/** Cheapest nightly room price (USD) per destination country. */
const MOCK_HOTEL_NIGHT_USD: Record<string, number> = {
  GE: 22,
  TR: 35,
  UZ: 25,
  KZ: 30,
  KG: 20,
  RU: 40,
  BY: 30,
  MD: 28,
  RS: 35,
  MY: 25,
  MV: 70,
  ID: 20,
  LK: 18,
  AE: 55,
  EG: 25,
  DE: 75,
  IT: 70,
  GB: 90,
};

/** Mock hotel tiers per city: star rating, name and price multiple of the cheapest night. */
const MOCK_HOTEL_TIERS = [
  { stars: 2, name: 'Mock Hostel', multiple: 1 },
  { stars: 3, name: 'Mock Hotel', multiple: 1.9 },
  { stars: 4, name: 'Mock Comfort Hotel', multiple: 3.2 },
  { stars: 5, name: 'Mock Grand Hotel', multiple: 4.8 },
] as const;

export class MockHotelProvider implements HotelProvider {
  readonly name = 'mock';

  async cheapestStay(q: HotelQuery): Promise<HotelQuote | null> {
    return (await this.stays(q))[0] ?? null;
  }

  /** Four deterministic hotels per city (2★, 3★, 4★, 5★), prices rising with the stars. */
  async stays(q: HotelQuery): Promise<HotelQuote[]> {
    const nightly = MOCK_HOTEL_NIGHT_USD[q.countryCode];
    if (nightly === undefined) return [];
    const nights = nightsBetween(q.checkIn, q.checkOut);
    if (nights <= 0) return [];
    return MOCK_HOTEL_TIERS.map((tier, i) => {
      // The 2★ keeps the original seed so cheapestStay prices stay as before.
      const seed = i === 0 ? `${q.city}-${q.checkIn}` : `${q.city}-${q.checkIn}-${tier.stars}`;
      const factor = 0.9 + stableUnit(seed) * 0.3;
      const perRoomNight = Math.round(nightly * tier.multiple * factor) * 100;
      return {
        provider: this.name,
        name: `${tier.name} ${q.city}`,
        stars: tier.stars,
        totalCents: perRoomNight * nights * q.rooms,
        currency: q.currency,
        bookingUrl: `${MOCK_BOOKING_HOST}/hotels?city=${q.city}&in=${q.checkIn}&out=${q.checkOut}&guests=${q.guests}&stars=${tier.stars}`,
      };
    }).sort((a, b) => a.totalCents - b.totalCents);
  }
}

type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

interface TpPrice {
  origin: string;
  destination: string;
  price: number;
  airline?: string;
  departure_at: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  link?: string;
}

/**
 * Travelpayouts Data API (Aviasales cached prices, "prices_for_dates").
 * Prices are from recent user searches (cache), so they are a guide, not a booking price.
 */
export class TravelpayoutsFlightProvider implements FlightProvider {
  readonly name = 'travelpayouts';
  static readonly API = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';
  static readonly SITE = 'https://www.aviasales.com';

  constructor(
    private readonly token: string | undefined = process.env.TRAVELPAYOUTS_TOKEN,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {
    if (!this.token)
      throw new ProviderNotConfiguredError('TravelpayoutsFlightProvider', 'TRAVELPAYOUTS_TOKEN');
  }

  /** One `prices_for_dates` request: every cached round trip departing in the month. */
  private async monthPrices(q: {
    origin: string;
    destination: string;
    month: string;
    currency: string;
  }): Promise<TpPrice[]> {
    const params = new URLSearchParams({
      origin: q.origin,
      destination: q.destination,
      departure_at: q.month,
      one_way: 'false',
      currency: q.currency.toLowerCase(),
      sorting: 'price',
      limit: '1000',
    });
    const res = await this.fetchImpl(`${TravelpayoutsFlightProvider.API}?${params}`, {
      headers: { 'X-Access-Token': this.token as string, 'Accept-Encoding': 'gzip' },
    });
    if (!res.ok) throw new Error(`Travelpayouts flights HTTP ${res.status}`);
    const body = (await res.json()) as { success?: boolean; data?: TpPrice[] };
    return body.data ?? [];
  }

  private link(p: TpPrice, origin: string, destination: string, depart: string, ret: string) {
    return p.link
      ? `${TravelpayoutsFlightProvider.SITE}${p.link}`
      : `${TravelpayoutsFlightProvider.SITE}/search/${origin}${ddmm(depart)}${destination}${ddmm(ret)}1`;
  }

  async cheapestRoundTrip(q: FlightQuery): Promise<FlightQuote | null> {
    // One request per month touched by the window; filter to the window locally.
    const lastDepart = addDays(q.departDate, q.flexDays);
    const months = [...new Set([q.departDate.slice(0, 7), lastDepart.slice(0, 7)])];
    const tripNights = nightsBetween(q.departDate, q.returnDate);
    let best: FlightQuote | null = null;
    for (const month of months) {
      for (const p of await this.monthPrices({ ...q, month })) {
        if (!p.return_at || typeof p.price !== 'number') continue;
        const depart = p.departure_at.slice(0, 10);
        const ret = p.return_at.slice(0, 10);
        if (depart < q.departDate || depart > lastDepart) continue;
        const nights = nightsBetween(depart, ret);
        if (nights !== tripNights) continue;
        const cents = Math.round(p.price * 100);
        if (best && cents >= best.pricePerPersonCents) continue;
        best = {
          provider: this.name,
          origin: p.origin,
          destination: p.destination,
          departDate: depart,
          returnDate: ret,
          pricePerPersonCents: cents,
          currency: q.currency,
          airline: p.airline ?? null,
          transfers: Math.max(p.transfers ?? 0, p.return_transfers ?? 0),
          bookingUrl: this.link(p, q.origin, q.destination, depart, ret),
        };
      }
    }
    return best;
  }

  /**
   * The month's cached fares grouped by departure day (same single request as above; the
   * month/calendar endpoints are not used until confirmed against the partner account).
   */
  async cheapestByDay(q: DayFareQuery): Promise<DayFare[]> {
    const byDay = new Map<string, DayFare>();
    for (const p of await this.monthPrices(q)) {
      if (!p.return_at || typeof p.price !== 'number') continue;
      const depart = p.departure_at.slice(0, 10);
      const ret = p.return_at.slice(0, 10);
      if (!depart.startsWith(q.month) || nightsBetween(depart, ret) !== q.nights) continue;
      const cents = Math.round(p.price * 100);
      const known = byDay.get(depart);
      if (known && known.pricePerPersonCents <= cents) continue;
      byDay.set(depart, {
        date: depart,
        returnDate: ret,
        pricePerPersonCents: cents,
        currency: q.currency,
        airline: p.airline ?? null,
        transfers: Math.max(p.transfers ?? 0, p.return_transfers ?? 0),
        bookingUrl: this.link(p, q.origin, q.destination, depart, ret),
      });
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
}

function ddmm(iso: string): string {
  return iso.slice(8, 10) + iso.slice(5, 7);
}

/**
 * Travelpayouts hotel data — stub. The public hotel cache API has changed over time;
 * the endpoint must be confirmed against the partner account before implementing.
 */
export class TravelpayoutsHotelProvider implements HotelProvider {
  readonly name = 'travelpayouts';

  constructor(private readonly token: string | undefined = process.env.TRAVELPAYOUTS_TOKEN) {
    if (!this.token)
      throw new ProviderNotConfiguredError('TravelpayoutsHotelProvider', 'TRAVELPAYOUTS_TOKEN');
  }

  async cheapestStay(_q: HotelQuery): Promise<HotelQuote | null> {
    throw new ProviderNotImplementedError('TravelpayoutsHotelProvider', 'cheapestStay');
  }

  async stays(_q: HotelQuery): Promise<HotelQuote[]> {
    throw new ProviderNotImplementedError('TravelpayoutsHotelProvider', 'stays');
  }
}

export function createFlightProvider(
  name: string | undefined = process.env.FLIGHT_PROVIDER,
): FlightProvider {
  switch (name ?? 'mock') {
    case 'mock':
      return new MockFlightProvider();
    case 'travelpayouts':
      return new TravelpayoutsFlightProvider();
    default:
      throw new Error(`Unknown FLIGHT_PROVIDER "${name}" (expected mock | travelpayouts)`);
  }
}

export function createHotelProvider(
  name: string | undefined = process.env.HOTEL_PROVIDER,
): HotelProvider {
  switch (name ?? 'mock') {
    case 'mock':
      return new MockHotelProvider();
    case 'travelpayouts':
      return new TravelpayoutsHotelProvider();
    default:
      throw new Error(`Unknown HOTEL_PROVIDER "${name}" (expected mock | travelpayouts)`);
  }
}
