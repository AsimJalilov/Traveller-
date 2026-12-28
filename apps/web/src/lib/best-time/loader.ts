import 'server-only';
import {
  ProviderNotConfiguredError,
  ProviderNotImplementedError,
  SEARCH_CURRENCY,
  addDays,
  bestTimeCacheKey,
  bestTimeWindow,
  cached,
  dailyCostsCents,
  fareMonthSample,
  parseTtl,
  pickHotelForStyle,
  roomsFor,
  routeUsualCents,
  spanDays,
  tryRestSpan,
  type BestTimeInput,
  type BestTimeQuery,
  type Cache,
  type DayFare,
  type FlightProvider,
  type HotelProvider,
  type HotelQuote,
  type MonthInput,
  type RateLimiter,
} from '@travelapp/core';
import { advisorRepo, alertRepo, getPrisma, type PrismaClient } from '@travelapp/db';
import { holidayName, regionName, type Locale } from '@travelapp/i18n';
import { userMoney } from '@/lib/currency';
import { getGuide } from '@/lib/country';
import { publishedHolidays, visaLeadDays } from '@/lib/holidays';
import { loadDayFares } from '@/lib/search/fare-calendar';
import { getSearchCache } from '@/lib/search/redis';
import { getLimiter, providersInfo, todayUtc } from '@/lib/search/search';
import { getVisaRule } from '@/lib/visa';

/** Kill switch (default on): entry points hidden, page and API 404. */
export const bestTimeEnabled = () => process.env.BEST_TIME_ENABLED !== 'false';

export interface BestTimeUser {
  homeAirport: string | null;
  currency: string | null;
  passport: string;
}

export interface BestTimeDeps {
  flights: FlightProvider;
  hotels: HotelProvider;
  isMock: boolean;
  cache?: Cache;
  limiter?: RateLimiter;
  today: string;
  db?: PrismaClient;
  /** Anonymous monthly samples (off in tests). */
  recordSamples?: boolean;
}

function defaultDeps(): BestTimeDeps {
  const { flights, hotels, isMock } = providersInfo();
  return {
    flights,
    hotels,
    isMock,
    cache: getSearchCache(),
    limiter: getLimiter(),
    today: todayUtc(),
    db: getPrisma(),
    recordSamples: true,
  };
}

/** Loaded months in the display currency, cached 1 h per query + currency. */
interface CachedMonths {
  currency: string;
  hotelsIncluded: boolean;
  months: MonthInput[];
  dailyCents: number | null;
}

const OUTLOOK_TTL_SECONDS = 3600;
const notIncluded = (e: unknown) =>
  e instanceof ProviderNotImplementedError || e instanceof ProviderNotConfiguredError;

/**
 * Inputs of the outlook for one route: per window month the fare calendar's cached month call
 * (same key, so both features share it), then one cached hotel call on that month's cheapest
 * day. Months load in parallel through the shared limiter; a failed month is marked, not fatal.
 * Prices are converted to the user's currency in whole units, like the calendar.
 */
export async function getBestTimeInput(
  user: BestTimeUser,
  query: BestTimeQuery,
  locale: Locale,
  deps: BestTimeDeps = defaultDeps(),
): Promise<BestTimeInput> {
  const window = bestTimeWindow(deps.today);
  const m = await userMoney(user.currency);
  const converts = m.converts(SEARCH_CURRENCY);
  const currency = converts ? m.currency : SEARCH_CURRENCY;
  const show = (usd: number) => Math.round((converts ? m.show(usd) : usd) / 100) * 100;
  const guide = await getGuide(query.countryCode, locale);
  const avgDaily = guide?.avgDailyBudget ?? null;
  const ttl = parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS);

  const loaded = await cached<CachedMonths>(
    deps.cache,
    bestTimeCacheKey(query, {
      flights: deps.flights.name,
      hotels: deps.hotels.name,
      currency,
      firstMonth: window[0] ?? '',
    }),
    OUTLOOK_TTL_SECONDS,
    async () => {
      let hotelsIncluded = true;
      const months = await Promise.all(
        window.map(async (month): Promise<MonthInput> => {
          let fares: DayFare[];
          try {
            fares = await loadDayFares(deps, { ...query, month });
          } catch (error) {
            console.error(
              '[best-time] month failed:',
              month,
              error instanceof Error ? error.message : error,
            );
            return { month, failed: true, fares: [], hotel: null };
          }
          const live = fares.filter((f) => f.date >= deps.today && f.date.startsWith(month));
          if (deps.recordSamples && deps.db)
            recordSample(deps.db, deps.flights.name, query, month, live, deps.today);
          const cheapest = [...live].sort(
            (a, b) => a.pricePerPersonCents - b.pricePerPersonCents || a.date.localeCompare(b.date),
          )[0];
          let hotel: MonthInput['hotel'] = null;
          if (cheapest && hotelsIncluded) {
            const checkOut = addDays(cheapest.date, query.nights);
            const rooms = roomsFor(query.travellers);
            const hq = {
              city: query.destination,
              countryCode: query.countryCode,
              checkIn: cheapest.date,
              checkOut,
              guests: query.travellers,
              rooms,
              currency: SEARCH_CURRENCY,
            };
            try {
              const quotes = await cached<HotelQuote[]>(
                deps.cache,
                // Same key as the budget calculator's hotel line.
                `hotels:${deps.hotels.name}:${query.countryCode}:${query.destination}:${cheapest.date}:${checkOut}:${query.travellers}:${rooms}:${SEARCH_CURRENCY}`,
                ttl,
                () =>
                  deps.limiter
                    ? deps.limiter.run(() => deps.hotels.stays(hq))
                    : deps.hotels.stays(hq),
              );
              const pick = pickHotelForStyle(quotes, query.style);
              hotel = pick ? { totalCents: show(pick.quote.totalCents), tier: pick.tier } : null;
            } catch (error) {
              // No hotel provider in production yet: "Otel daxil deyil", not an error.
              if (notIncluded(error)) hotelsIncluded = false;
              else
                console.error(
                  '[best-time] hotel failed:',
                  month,
                  error instanceof Error ? error.message : error,
                );
            }
          }
          return {
            month,
            failed: false,
            fares: live.map((f) => ({ date: f.date, cents: show(f.pricePerPersonCents) })),
            hotel,
          };
        }),
      );
      return {
        currency,
        hotelsIncluded,
        months: hotelsIncluded ? months : months.map((x) => ({ ...x, hotel: null })),
        dailyCents:
          avgDaily === null
            ? null
            : show(dailyCostsCents(avgDaily, query.style, query.nights + 1, query.travellers)),
      };
    },
  );

  const [rule, holidays, routeUsual] = await Promise.all([
    getVisaRule(user.passport, query.countryCode),
    publishedHolidays(),
    loadRouteUsual(deps, query.origin, query.countryCode),
  ]);
  return {
    query,
    currency: loaded.currency,
    isMock: deps.isMock,
    hotelsIncluded: loaded.hotelsIncluded,
    months: loaded.months,
    // A guide added or removed after caching still shows (or hides) the daily line.
    dailyCents:
      avgDaily === null
        ? null
        : (loaded.dailyCents ??
          show(dailyCostsCents(avgDaily, query.style, query.nights + 1, query.travellers))),
    holidays: holidays.flatMap((p) => {
      const span = tryRestSpan(p);
      if (!span) return [];
      return [
        {
          id: p.id,
          kind: p.kind,
          name: holidayName(locale, p.names),
          factsName: p.names.en,
          restStart: p.restStart,
          restEnd: p.restEnd,
          days: spanDays(p),
        },
      ];
    }),
    visa: {
      type: rule?.type ?? null,
      typicalProcessingDays: rule?.typicalProcessingDays ?? null,
      defaultLeadDays: visaLeadDays(),
    },
    routeUsualCents: routeUsual === null ? null : show(routeUsual),
    destinationName: regionName('en', query.countryCode),
  };
}

/** Usual price in price-watch checks on the route (USD), cached 24 h; null when too few. */
async function loadRouteUsual(deps: BestTimeDeps, origin: string, countryCode: string) {
  if (!deps.db) return null;
  const db = deps.db;
  try {
    return await cached<number | null>(
      deps.cache,
      `besttime:usual:${origin}:${countryCode}:${SEARCH_CURRENCY}`,
      24 * 3600,
      async () =>
        routeUsualCents(
          await alertRepo.routeSnapshots(
            db,
            origin,
            countryCode,
            new Date(Date.now() - 365 * 86_400_000),
            SEARCH_CURRENCY,
          ),
        ),
    );
  } catch {
    return null;
  }
}

function recordSample(
  db: PrismaClient,
  provider: string,
  q: BestTimeQuery,
  month: string,
  fares: DayFare[],
  today: string,
) {
  const s = fareMonthSample(fares.map((f) => ({ date: f.date, cents: f.pricePerPersonCents })));
  advisorRepo
    .upsertFareMonthSample(db, {
      provider,
      origin: q.origin,
      destination: q.destination,
      month,
      nights: q.nights,
      capturedOn: today,
      ...s,
    })
    .catch((e: unknown) =>
      console.warn('[best-time] sample not saved:', e instanceof Error ? e.message : e),
    );
}
