import 'server-only';
import {
  SEARCH_CURRENCY,
  buildFareCalendar,
  cached,
  fareCalendarMonthRange,
  parseTtl,
  type Cache,
  type DayFare,
  type FareCalendar,
  type FareCalendarQuery,
  type FlightProvider,
  type RateLimiter,
} from '@travelapp/core';
import { userMoney } from '@/lib/currency';
import { getSearchCache } from './redis';
import { getLimiter, providersInfo, todayUtc } from './search';

/** What the calendar needs from the signed-in user (all on the profile already). */
export interface FareCalendarUser {
  homeAirport: string | null;
  currency: string | null;
}

export interface FareCalendarDeps {
  flights: FlightProvider;
  isMock: boolean;
  cache?: Cache;
  limiter?: RateLimiter;
  today: string;
}

export interface FareCalendarData {
  query: FareCalendarQuery;
  /** Flight provider name (partner links go through `/go?p=`). */
  provider: string;
  /** Display currency of the cell prices (AZN/USD/EUR, or USD when no rate). */
  currency: string;
  isMock: boolean;
  calendar: FareCalendar;
  /** Provider price (USD cents) per date: the alert form takes it and converts. */
  providerCents: Record<string, number>;
  months: { first: string; last: string };
}

function defaultDeps(): FareCalendarDeps {
  const { flights, isMock } = providersInfo();
  return { flights, isMock, cache: getSearchCache(), limiter: getLimiter(), today: todayUtc() };
}

/** Raw query from page or API params; the origin falls back to the user's home airport. */
export function rawFareCalendarQuery(
  get: (key: string) => string | null | undefined,
  user: Pick<FareCalendarUser, 'homeAirport'>,
  names: { origin: string; destination: string } = { origin: 'from', destination: 'to' },
) {
  return {
    origin: get(names.origin) || user.homeAirport || null,
    destination: get(names.destination) ?? null,
    month: get('month') ?? null,
    nights: get('nights') ?? null,
  };
}

/**
 * One month of cheapest round trips per departure day, prices in the user's currency.
 * Raw provider fares are cached per provider, route, month, length and currency; provider
 * calls go through the shared limiter. Null when the provider failed.
 */
export async function getFareCalendar(
  user: FareCalendarUser,
  query: FareCalendarQuery,
  deps: FareCalendarDeps = defaultDeps(),
): Promise<FareCalendarData | null> {
  const { flights } = deps;
  const key = `farecal:${flights.name}:${query.origin}:${query.destination}:${query.month}:${query.nights}:${SEARCH_CURRENCY}`;
  try {
    const load = () =>
      flights.cheapestByDay({
        origin: query.origin,
        destination: query.destination,
        month: query.month,
        nights: query.nights,
        currency: SEARCH_CURRENCY,
      });
    const fares = await cached<DayFare[]>(
      deps.cache,
      key,
      parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
      () => (deps.limiter ? deps.limiter.run(load) : load()),
    );
    const m = await userMoney(user.currency);
    const converts = m.converts(SEARCH_CURRENCY);
    const currency = converts ? m.currency : SEARCH_CURRENCY;
    const shown = fares.map((f) => ({
      ...f,
      // Whole units: cached fares are a guide ("~129 ₼"), not a booking price.
      pricePerPersonCents:
        Math.round((converts ? m.show(f.pricePerPersonCents) : f.pricePerPersonCents) / 100) * 100,
      currency,
    }));
    return {
      query,
      provider: flights.name,
      currency,
      isMock: deps.isMock,
      calendar: buildFareCalendar(query.month, shown, deps.today),
      providerCents: Object.fromEntries(fares.map((f) => [f.date, f.pricePerPersonCents])),
      months: fareCalendarMonthRange(deps.today),
    };
  } catch (error) {
    console.error('[fare-calendar] failed:', error instanceof Error ? error.message : error);
    return null;
  }
}
