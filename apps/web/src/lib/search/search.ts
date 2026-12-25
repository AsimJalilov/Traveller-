import 'server-only';
import {
  RateLimiter,
  SEARCH_CURRENCY,
  addDays,
  budgetSearchSchema,
  checkSearchDates,
  createFlightProvider,
  createHotelProvider,
  parseTtl,
  searchBudgetTrips,
  type AffiliateKind,
  type BudgetSearchParams,
  type BudgetSearchResult,
} from '@travelapp/core';
import { userMoney } from '@/lib/currency';
import { getVisaProvider } from '@/lib/visa';
import { getSearchCache } from './redis';

export const SEARCH_FIELDS = [
  'origin',
  'departDate',
  'returnDate',
  'flexDays',
  'budget',
  'travelers',
  'visa',
] as const;

export type RawSearch = Partial<Record<(typeof SEARCH_FIELDS)[number], string>>;

/** First value of each known query param. */
export function pickSearchParams(sp: Record<string, string | string[] | undefined>): RawSearch {
  const out: RawSearch = {};
  for (const k of SEARCH_FIELDS) {
    const v = sp[k];
    out[k] = Array.isArray(v) ? v[0] : v;
  }
  return out;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Form defaults: a 5-night trip a month from now. */
export function searchDefaults(today: string, homeAirport: string | null) {
  const departDate = addDays(today, 30);
  return {
    origin: homeAirport ?? 'GYD',
    departDate,
    returnDate: addDays(departDate, 5),
    flexDays: '0',
    budget: '',
    travelers: '1',
    visa: 'easy',
  };
}

export type ParsedSearch =
  | { ok: true; params: BudgetSearchParams }
  | { ok: false; errors: Partial<Record<(typeof SEARCH_FIELDS)[number], string>> };

export function parseSearch(raw: RawSearch, today: string): ParsedSearch {
  const r = budgetSearchSchema.safeParse({
    origin: raw.origin,
    departDate: raw.departDate,
    returnDate: raw.returnDate,
    flexDays: raw.flexDays || undefined,
    budget: raw.budget,
    travelers: raw.travelers || undefined,
    visaFilter: raw.visa || undefined,
  });
  if (!r.success) {
    const errors: Partial<Record<(typeof SEARCH_FIELDS)[number], string>> = {};
    for (const issue of r.error.issues) {
      const raw = String(issue.path[0] ?? '');
      const field = (raw === 'visaFilter' ? 'visa' : raw) as (typeof SEARCH_FIELDS)[number];
      errors[field] ??= SEARCH_ERROR_CODES.has(issue.message) ? issue.message : 'generic';
    }
    // Show "date in the past" together with other errors, not only after they are fixed.
    if (
      !errors.departDate &&
      raw.departDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(raw.departDate) &&
      raw.departDate < today
    )
      errors.departDate = 'date_in_past';
    return { ok: false, errors };
  }
  const dateError = checkSearchDates(r.data, today);
  if (dateError) return { ok: false, errors: { departDate: dateError } };
  return { ok: true, params: r.data };
}

const SEARCH_ERROR_CODES = new Set([
  'origin_invalid',
  'date_invalid',
  'return_before_depart',
  'trip_too_long',
  'budget_min',
  'budget_invalid',
  'date_in_past',
  'date_too_far',
]);

const globalForLimiter = globalThis as unknown as { travelLimiter?: RateLimiter };

/** Shared provider limiter (search, fare calendar). */
export function getLimiter(): RateLimiter {
  globalForLimiter.travelLimiter ??= new RateLimiter(
    Math.max(1, Number(process.env.PROVIDER_MAX_CONCURRENCY) || 4),
    Math.max(0, Number(process.env.PROVIDER_MIN_INTERVAL_MS) || 0),
  );
  return globalForLimiter.travelLimiter;
}

export function providersInfo() {
  const flights = createFlightProvider();
  const hotels = createHotelProvider();
  return { flights, hotels, isMock: flights.name === 'mock' || hotels.name === 'mock' };
}

/**
 * Runs the search in the provider currency (USD) and returns amounts in the user's display
 * currency: the budget is typed in that currency, totals are converted at today's rate.
 * `option.flight` / `option.hotel` keep the provider's own prices (used for partner links).
 */
export async function runBudgetSearch(
  passport: string,
  params: BudgetSearchParams,
  preferredCurrency?: string | null,
): Promise<Omit<BudgetSearchResult, 'budgetCents'> & { budgetCents: number; isMock: boolean }> {
  const { flights, hotels, isMock } = providersInfo();
  const m = await userMoney(preferredCurrency);
  const from = SEARCH_CURRENCY;
  const converts = m.converts(from);
  const providerBudget = converts
    ? Math.max(1, Math.round(m.toStored(params.budget, from) / 100))
    : params.budget;
  const result = await searchBudgetTrips(
    passport,
    { ...params, budget: providerBudget },
    {
      visa: getVisaProvider(),
      flights,
      hotels,
      cache: getSearchCache(),
      cacheTtlSeconds: parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
      limiter: getLimiter(),
      onError: (destination, error) =>
        console.error(`[search] ${destination}:`, error instanceof Error ? error.message : error),
    },
  );
  if (!converts || result.currency !== from)
    return { ...result, budgetCents: result.budgetCents ?? params.budget * 100, isMock };
  const show = (c: number) => m.show(c, from);
  return {
    ...result,
    isMock,
    currency: m.currency,
    budgetCents: params.budget * 100,
    options: result.options.map((o) => ({
      ...o,
      flightTotalCents: show(o.flightTotalCents),
      hotelTotalCents: show(o.hotelTotalCents),
      totalCents: show(o.totalCents),
      perPersonCents: show(o.perPersonCents),
    })),
  };
}

/** Link through our redirect so the click is logged and the affiliate marker added. */
export function partnerHref(
  provider: string,
  kind: AffiliateKind,
  destination: string,
  url: string,
  /** Insurance market (local | international), logged with the click. */
  market?: string,
): string {
  const q = new URLSearchParams({ p: provider, k: kind, d: destination, u: url });
  if (market) q.set('m', market);
  return `/go?${q}`;
}
