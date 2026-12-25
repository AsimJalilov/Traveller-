import { z } from 'zod';
import { cached, type Cache } from '../cache/cache';
import { RateLimiter } from '../cache/rate-limit';
import { DESTINATION_AIRPORTS } from './airports';
import { MAX_BOOKING_HORIZON_DAYS, MAX_TRAVELERS } from './budget-search';
import { addDays, roomsFor, SEARCH_CURRENCY, type Cents } from './money';
import type { FlightProvider, FlightQuote, HotelProvider, HotelQuote } from './providers';

/** Travel styles, always in this order (cheapest first). */
export const TRAVEL_STYLES = ['budget', 'standard', 'comfort'] as const;
export type TravelStyle = (typeof TRAVEL_STYLES)[number];

/** Daily-cost factors per style (owner decision). The single place to change them. */
export const STYLE_FACTORS: Readonly<Record<TravelStyle, number>> = {
  budget: 1,
  standard: 2,
  comfort: 3,
};

export const ESTIMATE_MIN_DAYS = 1;
export const ESTIMATE_MAX_DAYS = 30;
export const ESTIMATE_DEFAULT_DAYS = 5;
export const ESTIMATE_DEFAULT_TRAVELERS = 1;
export const ESTIMATE_DEFAULT_STYLE: TravelStyle = 'budget';
/** The start date field is prefilled this many days ahead (a starting value, not a limit). */
export const ESTIMATE_DEFAULT_START_OFFSET_DAYS = 30;

/** Upper bound for a typed daily cost per person (major units). */
export const ESTIMATE_MAX_DAILY_CUSTOM = 100_000;

export const ESTIMATE_ERROR_CODES = [
  'days_invalid',
  'travelers_invalid',
  'style_invalid',
  'date_invalid',
  'date_in_past',
  'daily_invalid',
] as const;
export type EstimateErrorCode = (typeof ESTIMATE_ERROR_CODES)[number];

/** Calculator inputs. The start date may be any day from `today` (ISO, UTC) on. */
export function estimateSchema(today: string) {
  return z.object({
    days: z.coerce
      .number({ error: 'days_invalid' })
      .int('days_invalid')
      .min(ESTIMATE_MIN_DAYS, 'days_invalid')
      .max(ESTIMATE_MAX_DAYS, 'days_invalid')
      .default(ESTIMATE_DEFAULT_DAYS),
    travelers: z.coerce
      .number({ error: 'travelers_invalid' })
      .int('travelers_invalid')
      .min(1, 'travelers_invalid')
      .max(MAX_TRAVELERS, 'travelers_invalid')
      .default(ESTIMATE_DEFAULT_TRAVELERS),
    style: z.enum(TRAVEL_STYLES, { error: 'style_invalid' }).default(ESTIMATE_DEFAULT_STYLE),
    startDate: z.iso.date('date_invalid').refine((d) => d >= today, { message: 'date_in_past' }),
    /**
     * The traveller's own daily cost per person (their display currency), used only when the
     * country has no guide: we never invent a daily budget.
     */
    dailyCustom: z.coerce
      .number({ error: 'daily_invalid' })
      .positive('daily_invalid')
      .max(ESTIMATE_MAX_DAILY_CUSTOM, 'daily_invalid')
      .optional(),
  });
}

export type EstimateParams = z.output<ReturnType<typeof estimateSchema>>;

/**
 * Daily costs for everyone: per-person day amount (guide `avgDailyBudget` in USD, or the
 * traveller's own figure in their currency) × style factor × days × travellers.
 */
export function dailyCostsCents(
  avgDailyUsd: number,
  style: TravelStyle,
  days: number,
  travelers: number,
): Cents {
  return Math.round(avgDailyUsd * 100 * STYLE_FACTORS[style] * days * travelers);
}

/** How the hotel was chosen: cheapest of all, by star rating, or by price position (no stars). */
export type HotelTier = 'cheapest' | 'stars' | 'price_position';

const STAR_TIERS: Record<Exclude<TravelStyle, 'budget'>, (stars: number) => boolean> = {
  standard: (s) => s === 3,
  comfort: (s) => s >= 4,
};

/** Price position used when no hotel has stars for the tier: median and 80th percentile. */
const PRICE_POSITION: Record<Exclude<TravelStyle, 'budget'>, number> = {
  standard: 0.5,
  comfort: 0.8,
};

/**
 * Hotel for a travel style: budget → cheapest of any rating; standard → cheapest 3★;
 * comfort → cheapest 4★/5★. When no hotel has a rating for that tier, the hotel at the
 * median (standard) or 80th-percentile (comfort) price is used (nearest rank).
 */
export function pickHotelForStyle(
  quotes: readonly HotelQuote[],
  style: TravelStyle,
): { quote: HotelQuote; tier: HotelTier } | null {
  const sorted = [...quotes].sort((a, b) => a.totalCents - b.totalCents);
  const cheapest = sorted[0];
  if (!cheapest) return null;
  if (style === 'budget') return { quote: cheapest, tier: 'cheapest' };
  const match = sorted.find((q) => q.stars !== null && STAR_TIERS[style](q.stars));
  if (match) return { quote: match, tier: 'stars' };
  const index = Math.max(0, Math.ceil(PRICE_POSITION[style] * sorted.length) - 1);
  return { quote: sorted[index] ?? cheapest, tier: 'price_position' };
}

/** Lines priced by a provider. */
export type ProviderLine = 'flight' | 'hotel';
/** Breakdown lines; `daily` is missing when the country has no guide. */
export type EstimateLine = ProviderLine | 'daily';

export interface TripEstimate {
  /** Provider currency (USD). */
  currency: string;
  style: TravelStyle;
  factor: number;
  days: number;
  travelers: number;
  /** Departure (= start date) and return (start + days − 1). */
  startDate: string;
  endDate: string;
  /** Hotel nights: days − 1, at least 1. */
  nights: number;
  rooms: number;
  airport: string | null;
  flight: { quote: FlightQuote; totalCents: Cents } | null;
  hotel: { quote: HotelQuote; tier: HotelTier; totalCents: Cents } | null;
  /** Null when the country has no guide (no daily budget is invented). */
  dailyCents: Cents | null;
  /** Sum of the known lines (missing ones are left out). */
  totalCents: Cents;
  perPersonCents: Cents;
  /** Lines without a price (none known, far date, no airport, or a provider failure). */
  missing: EstimateLine[];
  /** Lines whose provider failed (a subset of `missing`). */
  failed: ProviderLine[];
}

export interface EstimateDeps {
  flights: FlightProvider;
  hotels: HotelProvider;
  /** ISO date (UTC) used for the provider horizon. */
  today: string;
  cache?: Cache;
  cacheTtlSeconds?: number;
  limiter?: RateLimiter;
  airports?: Readonly<Record<string, string>>;
  onError?: (line: ProviderLine, error: unknown) => void;
}

const defaultLimiter = new RateLimiter(4);

/**
 * Estimated trip cost in USD: cheapest round trip for everyone, the style's hotel for the
 * nights, and daily costs from the country guide. Flight and hotel degrade independently
 * (missing / failed); daily costs are left out (missing) when there is no guide. Cached.
 */
export async function estimateTrip(
  countryCode: string,
  origin: string,
  input: EstimateParams & { avgDailyUsd: number | null },
  deps: EstimateDeps,
): Promise<TripEstimate> {
  const airports = deps.airports ?? DESTINATION_AIRPORTS;
  const limiter = deps.limiter ?? defaultLimiter;
  const ttl = deps.cacheTtlSeconds ?? 3600;
  const currency = SEARCH_CURRENCY;
  const { days, travelers, style, startDate } = input;
  const endDate = addDays(startDate, days - 1);
  const nights = Math.max(1, days - 1);
  const checkOut = addDays(startDate, nights);
  const rooms = roomsFor(travelers);
  const airport = airports[countryCode] ?? null;
  const priceable = airport !== null && startDate <= addDays(deps.today, MAX_BOOKING_HORIZON_DAYS);
  const missing: EstimateLine[] = [];
  const failed: ProviderLine[] = [];

  const loadFlight = async (): Promise<TripEstimate['flight']> => {
    if (!priceable || airport === null || airport === origin) return null;
    const query = {
      origin,
      destination: airport,
      departDate: startDate,
      returnDate: endDate,
      flexDays: 0,
      currency,
    };
    try {
      const quote = await cached(
        deps.cache,
        `flight:${deps.flights.name}:${origin}:${airport}:${startDate}:${endDate}:0:${currency}`,
        ttl,
        () => limiter.run(() => deps.flights.cheapestRoundTrip(query)),
      );
      return quote ? { quote, totalCents: quote.pricePerPersonCents * travelers } : null;
    } catch (error) {
      failed.push('flight');
      deps.onError?.('flight', error);
      return null;
    }
  };

  const loadHotel = async (): Promise<TripEstimate['hotel']> => {
    if (!priceable || airport === null) return null;
    const query = {
      city: airport,
      countryCode,
      checkIn: startDate,
      checkOut,
      guests: travelers,
      rooms,
      currency,
    };
    try {
      const quotes = await cached(
        deps.cache,
        `hotels:${deps.hotels.name}:${countryCode}:${airport}:${startDate}:${checkOut}:${travelers}:${rooms}:${currency}`,
        ttl,
        () => limiter.run(() => deps.hotels.stays(query)),
      );
      const pick = pickHotelForStyle(quotes, style);
      return pick ? { ...pick, totalCents: pick.quote.totalCents } : null;
    } catch (error) {
      failed.push('hotel');
      deps.onError?.('hotel', error);
      return null;
    }
  };

  const [flight, hotel] = await Promise.all([loadFlight(), loadHotel()]);
  if (!flight) missing.push('flight');
  if (!hotel) missing.push('hotel');
  const dailyCents =
    input.avgDailyUsd === null ? null : dailyCostsCents(input.avgDailyUsd, style, days, travelers);
  if (dailyCents === null) missing.push('daily');
  const totalCents = (flight?.totalCents ?? 0) + (hotel?.totalCents ?? 0) + (dailyCents ?? 0);
  return {
    currency,
    style,
    factor: STYLE_FACTORS[style],
    days,
    travelers,
    startDate,
    endDate,
    nights,
    rooms,
    airport,
    flight,
    hotel,
    dailyCents,
    totalCents,
    perPersonCents: Math.ceil(totalCents / travelers),
    missing,
    failed: failed.sort(),
  };
}
