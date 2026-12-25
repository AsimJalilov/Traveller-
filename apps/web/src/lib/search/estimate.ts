import 'server-only';
import {
  ESTIMATE_ERROR_CODES,
  RateLimiter,
  SEARCH_CURRENCY,
  WEEKEND_DEFAULT_ORIGIN,
  addDays,
  dailyCostsCents,
  estimateSchema,
  estimateTrip,
  parseTtl,
  type Cache,
  type EstimateErrorCode,
  type EstimateLine,
  type EstimateParams,
  type FlightProvider,
  type HotelProvider,
  type HotelTier,
  type ProviderLine,
  type TravelStyle,
} from '@travelapp/core';
import { isLocale } from '@travelapp/i18n';
import { userMoney } from '@/lib/currency';
import { displayEstimate, type EstimateDisplay } from './estimate-display';
import { getSearchCache } from './redis';
import { partnerHref, providersInfo, todayUtc } from './search';

export const ESTIMATE_FIELDS = ['days', 'travelers', 'style', 'startDate', 'dailyCustom'] as const;
export type EstimateField = (typeof ESTIMATE_FIELDS)[number];
export type RawEstimate = Partial<Record<EstimateField, string | null>>;

export type ParsedEstimate =
  | { ok: true; params: EstimateParams }
  | { ok: false; field: EstimateField; code: EstimateErrorCode };

const CODES = new Set<string>(ESTIMATE_ERROR_CODES);

/** Validates calculator inputs; the first problem is returned as `{ field, code }`. */
export function parseEstimate(raw: RawEstimate, today: string): ParsedEstimate {
  const r = estimateSchema(today).safeParse({
    days: raw.days || undefined,
    travelers: raw.travelers || undefined,
    style: raw.style || undefined,
    startDate: raw.startDate ?? '',
    dailyCustom: raw.dailyCustom?.trim().replace(',', '.') || undefined,
  });
  if (r.success) return { ok: true, params: r.data };
  const issue = r.error.issues[0];
  const field = (ESTIMATE_FIELDS as readonly string[]).includes(String(issue?.path[0]))
    ? (issue?.path[0] as EstimateField)
    : 'startDate';
  const code = issue && CODES.has(issue.message) ? (issue.message as EstimateErrorCode) : null;
  return { ok: false, field, code: code ?? (`${field}_invalid` as EstimateErrorCode) };
}

/** Calculator result in the user's display currency, ready for the web card and the API. */
export interface EstimateView {
  currency: string;
  isMock: boolean;
  origin: string;
  style: TravelStyle;
  factor: number;
  days: number;
  travelers: number;
  startDate: string;
  endDate: string;
  nights: number;
  flight: { totalCents: number; transfers: number; href: string } | null;
  hotel: {
    totalCents: number;
    name: string;
    stars: number | null;
    tier: HotelTier;
    href: string;
  } | null;
  /** Null when the country has no guide and the traveller typed no daily cost. */
  dailyCents: number | null;
  /** Where the daily cost came from: the admin guide or the traveller's own figure. */
  dailySource: 'guide' | 'custom' | null;
  totalCents: number;
  perPersonCents: number;
  missing: EstimateLine[];
  failed: ProviderLine[];
  /** `/search` prefilled with these dates and travellers. */
  searchHref: string;
  /** Preformatted texts (server ICU data: browsers and Hermes lack some az formats). */
  display: EstimateDisplay;
}

export interface EstimateUser {
  homeAirport: string | null;
  currency: string | null;
}

export interface EstimateDeps {
  flights: FlightProvider;
  hotels: HotelProvider;
  isMock: boolean;
  cache?: Cache;
  today: string;
}

const g = globalThis as unknown as { estimateLimiter?: RateLimiter };

function defaultDeps(): EstimateDeps {
  const { flights, hotels, isMock } = providersInfo();
  return { flights, hotels, isMock, cache: getSearchCache(), today: todayUtc() };
}

/**
 * Estimated trip cost (flight + style hotel + daily costs) converted with `userMoney`
 * (guests: AZN). Partner links go through `/go`. Never throws: null on an unexpected error.
 */
export async function getTripEstimate(
  args: {
    countryCode: string;
    /** Guide `avgDailyBudget`; null when the country has no guide. */
    avgDailyUsd: number | null;
    params: EstimateParams;
    user: EstimateUser | null;
    locale: string;
  },
  deps: EstimateDeps = defaultDeps(),
): Promise<EstimateView | null> {
  const origin = args.user?.homeAirport ?? WEEKEND_DEFAULT_ORIGIN;
  try {
    g.estimateLimiter ??= new RateLimiter(
      Math.max(1, Number(process.env.PROVIDER_MAX_CONCURRENCY) || 4),
      Math.max(0, Number(process.env.PROVIDER_MIN_INTERVAL_MS) || 0),
    );
    const [m, r] = await Promise.all([
      userMoney(args.user?.currency),
      estimateTrip(
        args.countryCode,
        origin,
        {
          days: args.params.days,
          travelers: args.params.travelers,
          style: args.params.style,
          startDate: args.params.startDate,
          avgDailyUsd: args.avgDailyUsd,
        },
        {
          flights: deps.flights,
          hotels: deps.hotels,
          today: deps.today,
          cache: deps.cache,
          cacheTtlSeconds: parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
          limiter: g.estimateLimiter,
          onError: (line, error) =>
            console.error(
              `[estimate] ${args.countryCode} ${line}:`,
              error instanceof Error ? error.message : error,
            ),
        },
      ),
    ]);
    const converts = r.currency === SEARCH_CURRENCY && m.converts(SEARCH_CURRENCY);
    const show = (c: number) => (converts ? m.show(c, SEARCH_CURRENCY) : c);
    const flight = r.flight ? show(r.flight.totalCents) : 0;
    const hotel = r.hotel ? show(r.hotel.totalCents) : 0;
    // No guide: only the traveller's own figure (already in their currency) is used.
    const custom = r.dailyCents === null ? args.params.dailyCustom : undefined;
    const dailyCents =
      r.dailyCents !== null
        ? show(r.dailyCents)
        : custom !== undefined
          ? dailyCostsCents(custom, r.style, r.days, r.travelers)
          : null;
    const missing = r.missing.filter((l) => l !== 'daily' || dailyCents === null);
    // Sum the converted lines so the shown total always equals the shown rows.
    const total = flight + hotel + (dailyCents ?? 0);
    const view: Omit<EstimateView, 'display'> = {
      currency: converts ? m.currency : r.currency,
      isMock: deps.isMock,
      origin,
      style: r.style,
      factor: r.factor,
      days: r.days,
      travelers: r.travelers,
      startDate: r.startDate,
      endDate: r.endDate,
      nights: r.nights,
      flight: r.flight
        ? {
            totalCents: flight,
            transfers: r.flight.quote.transfers,
            href: partnerHref(
              r.flight.quote.provider,
              'flight',
              args.countryCode,
              r.flight.quote.bookingUrl,
            ),
          }
        : null,
      hotel: r.hotel
        ? {
            totalCents: hotel,
            name: r.hotel.quote.name,
            stars: r.hotel.quote.stars,
            tier: r.hotel.tier,
            href: partnerHref(
              r.hotel.quote.provider,
              'hotel',
              args.countryCode,
              r.hotel.quote.bookingUrl,
            ),
          }
        : null,
      dailyCents,
      dailySource: r.dailyCents !== null ? 'guide' : dailyCents !== null ? 'custom' : null,
      totalCents: total,
      perPersonCents: Math.ceil(total / r.travelers),
      missing,
      failed: r.failed,
      searchHref: estimateSearchHref(args.locale, { ...r, origin }),
    };
    return { ...view, display: displayEstimate(isLocale(args.locale) ? args.locale : 'az', view) };
  } catch (error) {
    console.error('[estimate] failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** `/search` link prefilled with the calculator's origin, dates and travellers (no budget). */
export function estimateSearchHref(
  locale: string,
  e: Pick<EstimateView, 'origin' | 'startDate' | 'endDate' | 'nights' | 'travelers'>,
): string {
  const q = new URLSearchParams({
    origin: e.origin,
    departDate: e.startDate,
    // Search needs at least one night, so a 1-day trip searches start → start + 1.
    returnDate: e.endDate > e.startDate ? e.endDate : addDays(e.startDate, 1),
    flexDays: '0',
    travelers: String(e.travelers),
  });
  return `/${locale}/search?${q}`;
}
