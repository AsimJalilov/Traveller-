import 'server-only';
import {
  RateLimiter,
  SEARCH_CURRENCY,
  WEEKEND_DEFAULT_ORIGIN,
  WEEKEND_DEFAULT_PASSPORT,
  nextWeekends,
  parseTtl,
  searchWeekendTrips,
  weekendTripsFailed,
  type Cache,
  type FlightProvider,
  type HotelProvider,
  type TripOption,
  type VisaDataProvider,
  type Weekend,
} from '@travelapp/core';
import { userMoney } from '@/lib/currency';
import { getVisaProvider } from '@/lib/visa';
import { getSearchCache } from './redis';
import { providersInfo, todayUtc } from './search';

/** What the weekend section needs from the signed-in user (all on the profile already). */
export interface WeekendUser {
  homeAirport: string | null;
  currency: string | null;
  passports: { countryCode: string }[];
}

export interface WeekendTrips {
  origin: string;
  passport: string;
  /** Display currency of the converted amounts (AZN/USD/EUR, or USD when no rate). */
  currency: string;
  isMock: boolean;
  weekends: (Weekend & { options: TripOption[] })[];
}

export interface WeekendDeps {
  visa: VisaDataProvider;
  flights: FlightProvider;
  hotels: HotelProvider;
  isMock: boolean;
  cache?: Cache;
  today: string;
}

const g = globalThis as unknown as { weekendLimiter?: RateLimiter };

function defaultDeps(): WeekendDeps {
  const { flights, hotels, isMock } = providersInfo();
  return {
    visa: getVisaProvider(),
    flights,
    hotels,
    isMock,
    cache: getSearchCache(),
    today: todayUtc(),
  };
}

export const weekendOrigin = (user: Pick<WeekendUser, 'homeAirport'>) =>
  user.homeAirport ?? WEEKEND_DEFAULT_ORIGIN;

/**
 * Next 4 weekends' cheapest visa-free trips for a signed-in user, amounts in their currency.
 * The whole result is cached (key per origin, passport, currency and first Friday); provider
 * quotes are also cached one by one. Returns null when the search failed.
 */
export async function getWeekendTrips(
  user: WeekendUser,
  deps: WeekendDeps = defaultDeps(),
): Promise<WeekendTrips | null> {
  const origin = weekendOrigin(user);
  const passport = user.passports[0]?.countryCode ?? WEEKEND_DEFAULT_PASSPORT;
  const ttl = parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS);
  try {
    const m = await userMoney(user.currency);
    const firstFriday = nextWeekends(deps.today, 1)[0]?.departDate ?? deps.today;
    const key = `weekend:${origin}:${passport}:${m.currency}:${firstFriday}`;
    const hit = await deps.cache?.get<WeekendTrips>(key).catch(() => undefined);
    if (hit) return hit;

    g.weekendLimiter ??= new RateLimiter(
      Math.max(1, Number(process.env.PROVIDER_MAX_CONCURRENCY) || 4),
      Math.max(0, Number(process.env.PROVIDER_MIN_INTERVAL_MS) || 0),
    );
    const result = await searchWeekendTrips(
      passport,
      { origin, today: deps.today },
      {
        visa: deps.visa,
        flights: deps.flights,
        hotels: deps.hotels,
        cache: deps.cache,
        cacheTtlSeconds: ttl,
        limiter: g.weekendLimiter,
        onError: (destination, error) =>
          console.error(
            `[weekend] ${destination}:`,
            error instanceof Error ? error.message : error,
          ),
      },
    );
    if (weekendTripsFailed(result)) return null;

    const converts = result.currency === SEARCH_CURRENCY && m.converts(SEARCH_CURRENCY);
    const show = (c: number) => (converts ? m.show(c, SEARCH_CURRENCY) : c);
    const trips: WeekendTrips = {
      origin,
      passport,
      currency: converts ? m.currency : result.currency,
      isMock: deps.isMock,
      weekends: result.weekends.map((w) => ({
        departDate: w.departDate,
        returnDate: w.returnDate,
        options: w.options.map((o) => ({
          ...o,
          flightTotalCents: show(o.flightTotalCents),
          hotelTotalCents: show(o.hotelTotalCents),
          totalCents: show(o.totalCents),
          perPersonCents: show(o.perPersonCents),
        })),
      })),
    };
    await deps.cache?.set(key, trips, ttl).catch(() => undefined);
    return trips;
  } catch (error) {
    console.error('[weekend] failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** `/search` link prefilled with one weekend's dates (no budget, so the form is not submitted). */
export function weekendSearchHref(locale: string, origin: string, w: Weekend): string {
  const q = new URLSearchParams({
    origin,
    departDate: w.departDate,
    returnDate: w.returnDate,
    flexDays: '0',
  });
  return `/${locale}/search?${q}`;
}

export type WeekendSectionData =
  { kind: 'guest' } | { kind: 'error' } | { kind: 'ok'; trips: WeekendTrips };

/** Guests get the sign-in teaser only: no providers are called and no prices are loaded. */
export async function loadWeekendSection(
  user: WeekendUser | null,
  deps?: () => WeekendDeps,
): Promise<WeekendSectionData> {
  if (!user) return { kind: 'guest' };
  const trips = await getWeekendTrips(user, deps ? deps() : defaultDeps());
  return trips ? { kind: 'ok', trips } : { kind: 'error' };
}
