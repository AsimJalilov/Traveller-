import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import type { Cents } from './money';
import { MOCK_BOOKING_HOST, stableUnit } from './providers';

/** A prepaid data-only eSIM plan for one destination country. */
export interface EsimPlan {
  id: string;
  provider: string;
  countryCode: string;
  name: string;
  /** null = unlimited data */
  dataGb: number | null;
  validityDays: number;
  priceCents: Cents;
  currency: string;
  /** Partner deep link without the affiliate marker. */
  bookingUrl: string;
}

export interface EsimProvider {
  readonly name: string;
  plansFor(countryCode: string, currency?: string): Promise<EsimPlan[]>;
}

const MOCK_TIERS = [
  { dataGb: 1, days: 7, usd: 4.5 },
  { dataGb: 3, days: 15, usd: 9 },
  { dataGb: 10, days: 30, usd: 21 },
  { dataGb: null, days: 7, usd: 29 },
] as const;

/** Deterministic fake plans so the app runs without partner keys. */
export class MockEsimProvider implements EsimProvider {
  readonly name = 'mock';

  async plansFor(countryCode: string, currency = 'USD'): Promise<EsimPlan[]> {
    const cc = countryCode.toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc)) return [];
    const factor = 0.8 + stableUnit(`esim-${cc}`) * 0.6;
    return MOCK_TIERS.map((tier, i) => ({
      id: `mock-${cc}-${i}`,
      provider: this.name,
      countryCode: cc,
      name: `${cc} ${tier.dataGb === null ? '∞' : `${tier.dataGb} GB`} · ${tier.days}d`,
      dataGb: tier.dataGb,
      validityDays: tier.days,
      priceCents: Math.round(tier.usd * factor * 100),
      currency,
      bookingUrl: `${MOCK_BOOKING_HOST}/esim?country=${cc}&plan=${i}`,
    }));
  }
}

/** Travelpayouts eSIM partner (e.g. Airalo/Yesim programs): waiting for the partner API choice. */
export class TravelpayoutsEsimProvider implements EsimProvider {
  readonly name = 'travelpayouts';
  constructor(token: string | undefined) {
    if (!token)
      throw new ProviderNotConfiguredError('TravelpayoutsEsimProvider', 'TRAVELPAYOUTS_TOKEN');
  }
  async plansFor(): Promise<EsimPlan[]> {
    throw new ProviderNotImplementedError('TravelpayoutsEsimProvider', 'plansFor');
  }
}

export function createEsimProvider(
  env: Record<string, string | undefined> = process.env,
): EsimProvider {
  const name = env.ESIM_PROVIDER || 'mock';
  switch (name) {
    case 'mock':
      return new MockEsimProvider();
    case 'travelpayouts':
      return new TravelpayoutsEsimProvider(env.TRAVELPAYOUTS_TOKEN);
    default:
      throw new Error(`Unknown ESIM_PROVIDER "${name}" (expected mock | travelpayouts)`);
  }
}

export interface RankedEsimPlan extends EsimPlan {
  /** Lowest price per GB among plans that cover the trip (unlimited counts as best only if alone). */
  bestValue: boolean;
}

/**
 * Plans that cover the trip length, cheapest first, at most `limit`.
 * If no plan is long enough, the longest plans are returned instead.
 */
export function pickEsimPlans(plans: EsimPlan[], tripDays?: number, limit = 3): RankedEsimPlan[] {
  const valid = plans.filter((p) => p.priceCents > 0 && p.validityDays > 0);
  let pool = tripDays ? valid.filter((p) => p.validityDays >= tripDays) : valid;
  if (pool.length === 0) {
    const longest = Math.max(0, ...valid.map((p) => p.validityDays));
    pool = valid.filter((p) => p.validityDays === longest);
  }
  const sorted = [...pool].sort((a, b) => a.priceCents - b.priceCents).slice(0, limit);
  const perGb = (p: EsimPlan) => (p.dataGb ? p.priceCents / p.dataGb : Number.POSITIVE_INFINITY);
  const metered = sorted.filter((p) => p.dataGb !== null);
  const best = metered.length > 1 ? metered.reduce((a, b) => (perGb(b) < perGb(a) ? b : a)) : null;
  return sorted.map((p) => ({ ...p, bestValue: best !== null && p.id === best.id }));
}
