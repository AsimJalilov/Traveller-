import 'server-only';
import {
  HOLIDAY_TRIPS_ALL,
  SEARCH_CURRENCY,
  WEEKEND_DEFAULT_ORIGIN,
  WEEKEND_DEFAULT_PASSPORT,
  holidayToday,
  holidayTripsCacheKey,
  holidayTripsFailed,
  parseTtl,
  parseVisaLeadDays,
  searchHolidayTrips,
  type Cache,
  type FlightProvider,
  type HolidayTripsResult,
  type HotelProvider,
  type VisaDataProvider,
} from '@travelapp/core';
import { getPrisma, holidayRepo, type PublicHolidayPeriod } from '@travelapp/db';
import { userMoney } from '@/lib/currency';
import { getVisaProvider } from '@/lib/visa';
import { getSearchCache } from '@/lib/search/redis';
import { getLimiter, providersInfo } from '@/lib/search/search';

/** Kill switch (default on). */
export const holidaysEnabled = () => process.env.HOLIDAYS_ENABLED !== 'false';

/**
 * Our own buffer for visa-required trips whose rule has no typical processing time
 * (VISA_LEAD_DAYS_DEFAULT, default 60). Not an official figure; never shown as one.
 */
export const visaLeadDays = () => parseVisaLeadDays(process.env.VISA_LEAD_DAYS_DEFAULT);

export const holidaysToday = (now = new Date()) => holidayToday(now);

const LIST_TTL_MS = 60 * 60_000;
const g = globalThis as unknown as {
  holidayList?: { at: number; rows: PublicHolidayPeriod[] };
};

/** Published periods (AZ), cached in memory for 1 h; admin changes clear it. */
export async function publishedHolidays(): Promise<PublicHolidayPeriod[]> {
  if (!holidaysEnabled()) return [];
  const hit = g.holidayList;
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.rows;
  try {
    const rows = await holidayRepo.publishedPeriods(getPrisma());
    g.holidayList = { at: Date.now(), rows };
    return rows;
  } catch (e) {
    console.error('[holidays] list failed:', e instanceof Error ? e.message : e);
    return hit?.rows ?? [];
  }
}

export function clearHolidayCache() {
  g.holidayList = undefined;
}

export async function publishedHoliday(id: string): Promise<PublicHolidayPeriod | null> {
  if (!holidaysEnabled()) return null;
  return (await publishedHolidays()).find((p) => p.id === id) ?? null;
}

export interface HolidayUser {
  homeAirport: string | null;
  currency: string | null;
  passports: { countryCode: string }[];
}

/** Cached trips of one period, amounts already in the user's display currency. */
export interface HolidayTripsView extends HolidayTripsResult {
  passport: string;
  isMock: boolean;
}

export interface HolidayDeps {
  visa: VisaDataProvider;
  flights: FlightProvider;
  hotels: HotelProvider;
  isMock: boolean;
  cache?: Cache;
}

function defaultDeps(): HolidayDeps {
  const { flights, hotels, isMock } = providersInfo();
  return { visa: getVisaProvider(), flights, hotels, isMock, cache: getSearchCache() };
}

export const holidayOrigin = (u: Pick<HolidayUser, 'homeAirport'>) =>
  u.homeAirport ?? WEEKEND_DEFAULT_ORIGIN;
export const holidayPassport = (u: Pick<HolidayUser, 'passports'>) =>
  u.passports[0]?.countryCode ?? WEEKEND_DEFAULT_PASSPORT;

export async function holidayTripsKey(
  user: HolidayUser,
  period: Pick<PublicHolidayPeriod, 'id' | 'restStart'>,
) {
  const m = await userMoney(user.currency);
  return {
    m,
    key: holidayTripsCacheKey({
      origin: holidayOrigin(user),
      passport: holidayPassport(user),
      currency: m.currency,
      periodId: period.id,
      restStart: period.restStart,
    }),
  };
}

/** Only what is already cached (home card: never calls a provider). */
export async function cachedHolidayTrips(
  user: HolidayUser,
  period: PublicHolidayPeriod,
): Promise<HolidayTripsView | null> {
  try {
    const { key } = await holidayTripsKey(user, period);
    return (await getSearchCache()?.get<HolidayTripsView>(key)) ?? null;
  } catch {
    return null;
  }
}

/**
 * Cheapest trips of every visa group for one rest span (signed-in users only). One result per
 * origin / passport / currency / period / span is cached for all users and serves every chip.
 * Returns null when the search failed.
 */
export async function getHolidayTrips(
  user: HolidayUser,
  period: PublicHolidayPeriod,
  deps: HolidayDeps = defaultDeps(),
): Promise<HolidayTripsView | null> {
  const origin = holidayOrigin(user);
  const passport = holidayPassport(user);
  const ttl = parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS);
  try {
    const { m, key } = await holidayTripsKey(user, period);
    const hit = await deps.cache?.get<HolidayTripsView>(key).catch(() => undefined);
    if (hit) return hit;

    const r = await searchHolidayTrips(
      passport,
      { origin, period, keepPerGroup: HOLIDAY_TRIPS_ALL },
      {
        visa: deps.visa,
        flights: deps.flights,
        hotels: deps.hotels,
        cache: deps.cache,
        cacheTtlSeconds: ttl,
        limiter: getLimiter(),
        onError: (destination, error) =>
          console.error(
            `[holidays] ${destination}:`,
            error instanceof Error ? error.message : error,
          ),
      },
    );
    if (holidayTripsFailed(r)) return null;
    const converts = r.currency === SEARCH_CURRENCY && m.converts(SEARCH_CURRENCY);
    const show = (c: number) => (converts ? m.show(c, SEARCH_CURRENCY) : c);
    const conv = (list: HolidayTripsResult['groups']['free']) =>
      list.map((o) => ({
        ...o,
        flightTotalCents: show(o.flightTotalCents),
        hotelTotalCents: show(o.hotelTotalCents),
        totalCents: show(o.totalCents),
        perPersonCents: show(o.perPersonCents),
      }));
    const view: HolidayTripsView = {
      ...r,
      currency: converts ? m.currency : r.currency,
      groups: {
        free: conv(r.groups.free),
        easy: conv(r.groups.easy),
        required: conv(r.groups.required),
      },
      passport,
      isMock: deps.isMock,
    };
    await deps.cache?.set(key, view, ttl).catch(() => undefined);
    return view;
  } catch (error) {
    console.error('[holidays] failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** `/search` prefilled with the span (`flexDays=0`) and the chip's visa filter. */
export function holidaySearchHref(
  locale: string,
  origin: string,
  p: Pick<PublicHolidayPeriod, 'restStart' | 'restEnd'>,
  visaFilter: 'visa_free' | 'easy' | 'all',
): string {
  const q = new URLSearchParams({
    origin,
    departDate: p.restStart,
    returnDate: p.restEnd,
    flexDays: '0',
    visa: visaFilter,
  });
  return `/${locale}/search?${q}`;
}
