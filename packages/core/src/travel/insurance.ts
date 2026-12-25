import type { VisaType } from '../visa/types';
import { MAX_TRAVELERS } from './budget-search';
import { addDays, nightsBetween, type Cents } from './money';
import { MOCK_BOOKING_HOST, stableUnit } from './providers';

/**
 * Travel insurance comparison. Several providers (local Azerbaijani and international insurers)
 * run at once and their quotes are merged into one neutral table: the user chooses, we never
 * recommend. Values are shown as the provider states them; unknown values stay `null`.
 */
export type InsuranceMarket = 'local' | 'international';
export const INSURANCE_MARKETS: readonly InsuranceMarket[] = ['local', 'international'];

export interface InsuranceQuery {
  destinationCode: string;
  /** YYYY-MM-DD, first day of cover. */
  startDate: string;
  /** YYYY-MM-DD, last day of cover. */
  endDate: string;
  travelers: number;
  /** Preferred price currency (a hint; providers may answer in their own currency). */
  currency: string;
}

export interface InsuranceQuote {
  id: string;
  provider: string;
  market: InsuranceMarket;
  /** As given by the provider (never invented in code). */
  insurerName: string;
  planName: string;
  /** Total cover (major units), null when the provider does not say. */
  coverAmount: number | null;
  coverCurrency: string;
  /** Medical expenses covered, as stated by the provider. */
  medical: boolean | null;
  /** Valid for a Schengen visa application, as stated by the provider. */
  schengenValid: boolean | null;
  /** Major units, null when not given. */
  deductible: number | null;
  deductibleCurrency: string | null;
  /** Total price for all travellers and days ("from": age and details may change it). */
  priceCents: Cents;
  currency: string;
  /** Policy terms page at the insurer. */
  termsUrl: string;
  /** Partner deep link without the affiliate marker. */
  bookingUrl: string;
}

export interface InsuranceProvider {
  readonly name: string;
  readonly market: InsuranceMarket;
  quotesFor(q: InsuranceQuery): Promise<InsuranceQuote[]>;
}

/** Number of covered days (both ends included, at least 1). */
export function coverDays(startDate: string, endDate: string): number {
  return Math.max(1, nightsBetween(startDate, endDate) + 1);
}

interface MockPlan {
  insurer: string;
  plan: string;
  cover: number | null;
  coverCurrency: string;
  medical: boolean | null;
  schengen: boolean | null;
  deductible: number | null;
  perDay: number;
}

function mockQuotes(
  name: string,
  market: InsuranceMarket,
  currency: string,
  plans: readonly MockPlan[],
  q: InsuranceQuery,
): InsuranceQuote[] {
  const cc = q.destinationCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return [];
  const days = coverDays(q.startDate, q.endDate);
  const travelers = Math.max(1, Math.floor(q.travelers));
  return plans.map((p, i) => {
    const factor = 0.85 + stableUnit(`${name}-${cc}-${i}`) * 0.3;
    const query = `country=${cc}&plan=${i}&from=${q.startDate}&to=${q.endDate}&n=${travelers}`;
    return {
      id: `${name}-${cc}-${i}`,
      provider: name,
      market,
      insurerName: p.insurer,
      planName: p.plan,
      coverAmount: p.cover,
      coverCurrency: p.coverCurrency,
      medical: p.medical,
      schengenValid: p.schengen,
      deductible: p.deductible,
      deductibleCurrency: p.deductible === null ? null : p.coverCurrency,
      priceCents: Math.max(100, Math.round(p.perDay * days * travelers * factor * 100)),
      currency,
      termsUrl: `${MOCK_BOOKING_HOST}/insurance/terms?${query}`,
      bookingUrl: `${MOCK_BOOKING_HOST}/insurance?${query}`,
    };
  });
}

/** Fake local insurers ("Test Sığorta A/B"), prices in AZN. */
export class MockLocalInsuranceProvider implements InsuranceProvider {
  readonly name = 'mock-local';
  readonly market = 'local' as const;
  private static readonly PLANS: readonly MockPlan[] = [
    {
      insurer: 'Test Sığorta A',
      plan: 'Şengen Standart',
      cover: 30_000,
      coverCurrency: 'EUR',
      medical: true,
      schengen: true,
      deductible: null,
      perDay: 2.1,
    },
    {
      insurer: 'Test Sığorta A',
      plan: 'Səyahət Ekonom',
      cover: 15_000,
      coverCurrency: 'EUR',
      medical: true,
      schengen: false,
      deductible: 50,
      perDay: 1.3,
    },
    {
      insurer: 'Test Sığorta B',
      plan: 'Avropa Plus',
      cover: 50_000,
      coverCurrency: 'EUR',
      medical: true,
      schengen: true,
      deductible: 30,
      perDay: 3.2,
    },
  ];
  async quotesFor(q: InsuranceQuery) {
    return mockQuotes(this.name, this.market, 'AZN', MockLocalInsuranceProvider.PLANS, q);
  }
}

/** Fake international insurers ("Test Insurance C/D"), prices in EUR. */
export class MockInternationalInsuranceProvider implements InsuranceProvider {
  readonly name = 'mock-international';
  readonly market = 'international' as const;
  private static readonly PLANS: readonly MockPlan[] = [
    {
      insurer: 'Test Insurance C',
      plan: 'Basic',
      cover: 30_000,
      coverCurrency: 'EUR',
      medical: true,
      schengen: true,
      deductible: 100,
      perDay: 1.4,
    },
    {
      insurer: 'Test Insurance C',
      plan: 'Premium',
      cover: 100_000,
      coverCurrency: 'EUR',
      medical: true,
      schengen: true,
      deductible: null,
      perDay: 2.6,
    },
    {
      insurer: 'Test Insurance D',
      plan: 'Explorer',
      cover: 50_000,
      coverCurrency: 'USD',
      medical: true,
      schengen: null,
      deductible: 50,
      perDay: 1.9,
    },
  ];
  async quotesFor(q: InsuranceQuery) {
    return mockQuotes(this.name, this.market, 'EUR', MockInternationalInsuranceProvider.PLANS, q);
  }
}

export const DEFAULT_INSURANCE_PROVIDERS = 'mock-local,mock-international';

/**
 * Providers from `INSURANCE_PROVIDERS` (comma list). Each signed partner gets its own adapter
 * here; until then only the mocks exist. An unknown name throws (misconfiguration).
 */
export function createInsuranceProviders(
  env: Record<string, string | undefined> = process.env,
): InsuranceProvider[] {
  const names = (env.INSURANCE_PROVIDERS || DEFAULT_INSURANCE_PROVIDERS)
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);
  return [...new Set(names)].map((name) => {
    switch (name) {
      case 'mock-local':
        return new MockLocalInsuranceProvider();
      case 'mock-international':
        return new MockInternationalInsuranceProvider();
      default:
        throw new Error(
          `Unknown INSURANCE_PROVIDERS entry "${name}" (expected mock-local | mock-international)`,
        );
    }
  });
}

export const isMockInsuranceProvider = (name: string) => name.startsWith('mock');

// ---------- Visa requirement (stored record) ----------

/** Stored by admins (InsuranceRequirement); seed rows are drafts until an admin verifies them. */
export const INSURANCE_REQUIREMENT_DRAFT = 'seed-draft';

export interface InsuranceRequirementRule {
  required: boolean;
  minMedicalCover: number;
  coverCurrency: string;
  appliesTo: readonly VisaType[];
  verifiedBy: string;
}

/** Whether a stored requirement is shown for this visa type (never drafts, never visa-free). */
export function requirementApplies(
  req: InsuranceRequirementRule | null | undefined,
  visaType: VisaType | null | undefined,
): boolean {
  if (!req || !req.required || req.verifiedBy === INSURANCE_REQUIREMENT_DRAFT) return false;
  if (!visaType || visaType === 'visa_free') return false;
  return req.appliesTo.includes(visaType);
}

// ---------- Comparison ----------

export interface ComparedQuote extends InsuranceQuote {
  /**
   * The rule chip: true/false when the cover currency matches the stored requirement,
   * null when it does not, the cover is unknown, or there is no requirement.
   * This is a readable rule check, never a recommendation.
   */
  meetsRequirement: boolean | null;
}

export type InsuranceSort = 'price' | 'cover';
export const INSURANCE_SORTS: readonly InsuranceSort[] = ['price', 'cover'];

export interface CoverThreshold {
  amount: number;
  currency: string;
}

export interface InsuranceFilters {
  schengenOnly?: boolean;
  minCover?: CoverThreshold | null;
  sort?: InsuranceSort;
}

/** One provider's answer: quotes, or null when it failed. */
export interface InsuranceProviderResult {
  provider: string;
  market: InsuranceMarket;
  quotes: InsuranceQuote[] | null;
}

/** Runs every provider at once; a failing provider never hides the others. */
export async function settleInsurance(
  providers: readonly InsuranceProvider[],
  load: (p: InsuranceProvider) => Promise<InsuranceQuote[]>,
  onError?: (provider: string, error: unknown) => void,
): Promise<InsuranceProviderResult[]> {
  const settled = await Promise.allSettled(providers.map((p) => load(p)));
  return settled.map((r, i) => {
    const p = providers[i] as InsuranceProvider;
    if (r.status === 'rejected') onError?.(p.name, r.reason);
    return {
      provider: p.name,
      market: p.market,
      quotes: r.status === 'fulfilled' ? r.value : null,
    };
  });
}

export interface InsuranceRequirementCheck {
  minMedicalCover: number;
  coverCurrency: string;
}

function meets(q: InsuranceQuote, req: InsuranceRequirementCheck | null): boolean | null {
  if (!req || q.coverAmount === null) return null;
  if (q.coverCurrency.toUpperCase() !== req.coverCurrency.toUpperCase()) return null;
  if (q.medical === false) return false;
  return q.coverAmount >= req.minMedicalCover;
}

/**
 * Merges the providers' quotes (each keeps its market), drops unusable ones (no positive price,
 * no terms link) and sets the rule chip. Failed providers are reported by market.
 */
export function mergeInsurance(
  results: readonly InsuranceProviderResult[],
  requirement: InsuranceRequirementCheck | null,
): { quotes: ComparedQuote[]; failedMarkets: InsuranceMarket[]; allFailed: boolean } {
  const failed = new Set<InsuranceMarket>();
  const quotes: ComparedQuote[] = [];
  for (const r of results) {
    if (r.quotes === null) {
      failed.add(r.market);
      continue;
    }
    for (const q of r.quotes) {
      if (!(q.priceCents > 0) || !q.termsUrl) continue;
      quotes.push({ ...q, market: r.market, meetsRequirement: meets(q, requirement) });
    }
  }
  return {
    quotes,
    failedMarkets: INSURANCE_MARKETS.filter((m) => failed.has(m)),
    allFailed: results.length > 0 && results.every((r) => r.quotes === null),
  };
}

/** Filters and sorts (price ascending by default; cover descending, ties by price). */
export function filterInsurance<T extends InsuranceQuote>(
  quotes: readonly T[],
  { schengenOnly = false, minCover = null, sort = 'price' }: InsuranceFilters = {},
): T[] {
  const kept = quotes.filter((q) => {
    if (schengenOnly && q.schengenValid !== true) return false;
    if (minCover) {
      if (q.coverAmount === null) return false;
      if (q.coverCurrency.toUpperCase() !== minCover.currency.toUpperCase()) return false;
      if (q.coverAmount < minCover.amount) return false;
    }
    return true;
  });
  const byPrice = (a: T, b: T) => a.priceCents - b.priceCents || a.id.localeCompare(b.id);
  return kept.sort(
    sort === 'cover'
      ? (a, b) => (b.coverAmount ?? -1) - (a.coverAmount ?? -1) || byPrice(a, b)
      : byPrice,
  );
}

/** Merge + filter + sort in one step (no recommendation flag is ever added). */
export function compareInsurance(
  results: readonly InsuranceProviderResult[],
  opts: InsuranceFilters & { requirement: InsuranceRequirementCheck | null },
) {
  const merged = mergeInsurance(results, opts.requirement);
  return {
    quotes: filterInsurance(merged.quotes, opts),
    total: merged.quotes.length,
    failedMarkets: merged.failedMarkets,
    allFailed: merged.allFailed,
  };
}

/**
 * Min-cover chips from the offers' own cover values, in ONE currency (never € and $ mixed):
 * the requirement's currency when offers use it, else the currency most offers use.
 */
export function insuranceCoverOptions(
  quotes: readonly InsuranceQuote[],
  preferredCurrency?: string | null,
): CoverThreshold[] {
  const covered = quotes.filter((q) => q.coverAmount !== null && q.coverAmount > 0);
  const counts = new Map<string, number>();
  for (const q of covered) {
    const c = q.coverCurrency.toUpperCase();
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const preferred = preferredCurrency?.toUpperCase();
  const currency =
    preferred && counts.has(preferred)
      ? preferred
      : [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  if (!currency) return [];
  const amounts = new Set(
    covered
      .filter((q) => q.coverCurrency.toUpperCase() === currency)
      .map((q) => q.coverAmount ?? 0),
  );
  return [...amounts].sort((a, b) => a - b).map((amount) => ({ amount, currency }));
}

/** `minCover` query value "30000" + currency "EUR" → threshold; anything else → null. */
export function parseCoverThreshold(
  amount: string | null | undefined,
  currency: string | null | undefined,
): CoverThreshold | null {
  if (!amount || !/^\d{1,9}$/.test(amount)) return null;
  const n = Number(amount);
  if (n <= 0) return null;
  const cur = (currency || 'EUR').toUpperCase();
  return /^[A-Z]{3}$/.test(cur) ? { amount: n, currency: cur } : null;
}

export const INSURANCE_DEFAULT_DAYS = 7;
export const INSURANCE_DEFAULT_START_OFFSET_DAYS = 14;
export const INSURANCE_MAX_DAYS = 180;

/** Country page window: 7 days starting 14 days from today. */
export function defaultInsuranceWindow(today: string) {
  const startDate = addDays(today, INSURANCE_DEFAULT_START_OFFSET_DAYS);
  return { startDate, endDate: addDays(startDate, INSURANCE_DEFAULT_DAYS - 1) };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: string) => ISO_DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * API query → cover window. Missing values use the country-page default (7 days from today + 14,
 * one traveller). Start may not be in the past; at most INSURANCE_MAX_DAYS days.
 */
export function parseInsuranceWindow(
  raw: { start?: string | null; end?: string | null; travelers?: string | null },
  today: string,
):
  | { ok: true; startDate: string; endDate: string; travelers: number }
  | { ok: false; field: 'start' | 'end' | 'travelers' } {
  const def = defaultInsuranceWindow(today);
  const startDate = raw.start || def.startDate;
  if (!validDay(startDate) || startDate < today) return { ok: false, field: 'start' };
  const endDate =
    raw.end || (raw.start ? addDays(startDate, INSURANCE_DEFAULT_DAYS - 1) : def.endDate);
  if (!validDay(endDate) || endDate < startDate) return { ok: false, field: 'end' };
  if (coverDays(startDate, endDate) > INSURANCE_MAX_DAYS) return { ok: false, field: 'end' };
  const travelers = raw.travelers ? Number(raw.travelers) : 1;
  if (!Number.isInteger(travelers) || travelers < 1 || travelers > MAX_TRAVELERS)
    return { ok: false, field: 'travelers' };
  return { ok: true, startDate, endDate, travelers };
}
