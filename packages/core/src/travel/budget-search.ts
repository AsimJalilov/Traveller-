import { z } from 'zod';
import { cached, type Cache } from '../cache/cache';
import { RateLimiter } from '../cache/rate-limit';
import type { VisaDataProvider, VisaRuleRecord } from '../providers/visa-data';
import { matchesVisaFilter, type VisaFilter } from '../visa/types';
import { DESTINATION_AIRPORTS, IATA_CODE } from './airports';
import { addDays, nightsBetween, roomsFor, SEARCH_CURRENCY, type Cents } from './money';
import type { FlightProvider, FlightQuote, HotelProvider, HotelQuote } from './providers';

export const MAX_TRIP_NIGHTS = 30;
export const MAX_FLEX_DAYS = 7;
export const MAX_TRAVELERS = 9;
export const MAX_BOOKING_HORIZON_DAYS = 365;

export const budgetSearchSchema = z
  .object({
    origin: z.string().trim().toUpperCase().regex(IATA_CODE, 'origin_invalid'),
    departDate: z.iso.date('date_invalid'),
    returnDate: z.iso.date('date_invalid'),
    flexDays: z.coerce.number().int().min(0).max(MAX_FLEX_DAYS).default(0),
    budget: z.coerce
      .number({ error: 'budget_invalid' })
      .int('budget_invalid')
      .min(50, 'budget_min')
      .max(100_000, 'budget_invalid'),
    travelers: z.coerce.number().int().min(1).max(MAX_TRAVELERS).default(1),
    visaFilter: z.enum(['visa_free', 'easy', 'all']).default('easy'),
  })
  .superRefine((v, ctx) => {
    const nights = nightsBetween(v.departDate, v.returnDate);
    if (nights < 1)
      ctx.addIssue({ code: 'custom', path: ['returnDate'], message: 'return_before_depart' });
    else if (nights > MAX_TRIP_NIGHTS)
      ctx.addIssue({ code: 'custom', path: ['returnDate'], message: 'trip_too_long' });
  });

export type BudgetSearchInput = z.input<typeof budgetSearchSchema>;
export type BudgetSearchParams = z.output<typeof budgetSearchSchema>;

/**
 * Internal search query: like the validated form params, but the budget may be `null`
 * (no cap: every option is "within budget") and any visa filter may be used.
 */
export type BudgetSearchQuery = Omit<BudgetSearchParams, 'budget' | 'visaFilter'> & {
  budget: number | null;
  visaFilter: VisaFilter;
};

/** Validates dates against "today" (separate so the schema stays pure). */
export function checkSearchDates(p: BudgetSearchParams, today: string): string | null {
  if (p.departDate < today) return 'date_in_past';
  if (p.departDate > addDays(today, MAX_BOOKING_HORIZON_DAYS)) return 'date_too_far';
  return null;
}

export interface TripOption {
  destinationCode: string;
  airport: string;
  visa: Pick<VisaRuleRecord, 'type' | 'maxStayDays' | 'lastVerifiedAt' | 'sourceUrl'> & {
    /** Admin-entered typical processing days (visa-required lead-time check), if any. */
    typicalProcessingDays?: number | null;
  };
  departDate: string;
  returnDate: string;
  nights: number;
  flight: FlightQuote;
  hotel: HotelQuote;
  flightTotalCents: Cents;
  hotelTotalCents: Cents;
  totalCents: Cents;
  perPersonCents: Cents;
  withinBudget: boolean;
  /** Trip is longer than the allowed visa-free / on-arrival stay. */
  exceedsMaxStay: boolean;
}

export interface BudgetSearchResult {
  currency: string;
  /** Null when the search had no budget cap. */
  budgetCents: Cents | null;
  options: TripOption[];
  /** Destinations considered (visa filter passed, airport known). */
  checked: number;
  /** Destinations with no flight or hotel price in the window. */
  noPrice: string[];
  /** Destinations where a provider failed (results may be incomplete). */
  failed: string[];
}

export interface BudgetSearchDeps {
  visa: VisaDataProvider;
  flights: FlightProvider;
  hotels: HotelProvider;
  cache?: Cache;
  cacheTtlSeconds?: number;
  /** Shared limiter so provider rate limits hold across concurrent searches. */
  limiter?: RateLimiter;
  airports?: Readonly<Record<string, string>>;
  onError?: (destination: string, error: unknown) => void;
}

const defaultLimiter = new RateLimiter(4);

/**
 * For each destination the passport can enter (per filter): cheapest round trip
 * for everyone + cheapest stay for the actual flight dates. Ranked by total cost.
 */
export async function searchBudgetTrips(
  passportCountryCode: string,
  p: BudgetSearchQuery,
  deps: BudgetSearchDeps,
): Promise<BudgetSearchResult> {
  const airports = deps.airports ?? DESTINATION_AIRPORTS;
  const limiter = deps.limiter ?? defaultLimiter;
  const ttl = deps.cacheTtlSeconds ?? 3600;
  const currency = SEARCH_CURRENCY;
  const budgetCents = p.budget === null ? null : p.budget * 100;

  const rules = (await deps.visa.getRulesForPassport(passportCountryCode)).filter(
    (r) =>
      r.destinationCode !== passportCountryCode &&
      matchesVisaFilter(r.type, p.visaFilter) &&
      airports[r.destinationCode] !== undefined &&
      airports[r.destinationCode] !== p.origin,
  );

  const noPrice: string[] = [];
  const failed: string[] = [];

  const results = await Promise.all(
    rules.map(async (rule): Promise<TripOption | null> => {
      const airport = airports[rule.destinationCode] as string;
      try {
        const flightQuery = {
          origin: p.origin,
          destination: airport,
          departDate: p.departDate,
          returnDate: p.returnDate,
          flexDays: p.flexDays,
          currency,
        };
        const flight = await cached(
          deps.cache,
          `flight:${deps.flights.name}:${p.origin}:${airport}:${p.departDate}:${p.returnDate}:${p.flexDays}:${currency}`,
          ttl,
          () => limiter.run(() => deps.flights.cheapestRoundTrip(flightQuery)),
        );
        if (!flight) {
          noPrice.push(rule.destinationCode);
          return null;
        }
        const rooms = roomsFor(p.travelers);
        const hotelQuery = {
          city: airport,
          countryCode: rule.destinationCode,
          checkIn: flight.departDate,
          checkOut: flight.returnDate,
          guests: p.travelers,
          rooms,
          currency,
        };
        const hotel = await cached(
          deps.cache,
          `hotel:${deps.hotels.name}:${rule.destinationCode}:${airport}:${flight.departDate}:${flight.returnDate}:${p.travelers}:${rooms}:${currency}`,
          ttl,
          () => limiter.run(() => deps.hotels.cheapestStay(hotelQuery)),
        );
        if (!hotel) {
          noPrice.push(rule.destinationCode);
          return null;
        }
        const nights = nightsBetween(flight.departDate, flight.returnDate);
        const flightTotalCents = flight.pricePerPersonCents * p.travelers;
        const totalCents = flightTotalCents + hotel.totalCents;
        return {
          destinationCode: rule.destinationCode,
          airport,
          visa: {
            type: rule.type,
            maxStayDays: rule.maxStayDays,
            lastVerifiedAt: rule.lastVerifiedAt,
            sourceUrl: rule.sourceUrl,
            typicalProcessingDays: rule.typicalProcessingDays ?? null,
          },
          departDate: flight.departDate,
          returnDate: flight.returnDate,
          nights,
          flight,
          hotel,
          flightTotalCents,
          hotelTotalCents: hotel.totalCents,
          totalCents,
          perPersonCents: Math.ceil(totalCents / p.travelers),
          withinBudget: budgetCents === null || totalCents <= budgetCents,
          // Stay days counted inclusively (arrival and departure day).
          exceedsMaxStay: rule.maxStayDays !== null && nights + 1 > rule.maxStayDays,
        };
      } catch (error) {
        failed.push(rule.destinationCode);
        deps.onError?.(rule.destinationCode, error);
        return null;
      }
    }),
  );

  const options = results
    .filter((o): o is TripOption => o !== null)
    .sort(
      (a, b) =>
        Number(a.exceedsMaxStay) - Number(b.exceedsMaxStay) ||
        a.totalCents - b.totalCents ||
        a.destinationCode.localeCompare(b.destinationCode),
    );

  return {
    currency,
    budgetCents,
    options,
    checked: rules.length,
    noPrice: noPrice.sort(),
    failed: failed.sort(),
  };
}
