import 'server-only';
import {
  CachedRates,
  DEFAULT_DISPLAY_CURRENCY,
  SEARCH_CURRENCY,
  convertCents,
  createCurrencyRateProvider,
  isDisplayCurrency,
  type DisplayCurrency,
} from '@travelapp/core';

/** The user's display currency (AZN for guests and unknown values). */
export function displayCurrency(preferred: string | null | undefined): DisplayCurrency {
  return isDisplayCurrency(preferred) ? preferred : DEFAULT_DISPLAY_CURRENCY;
}

const g = globalThis as unknown as { __travelRates?: CachedRates };

function rates() {
  g.__travelRates ??= new CachedRates(createCurrencyRateProvider(process.env), 6 * 3_600_000, (e) =>
    console.warn('[rates] using fallback rates:', e instanceof Error ? e.message : e),
  );
  return g.__travelRates;
}

/**
 * Prices in the user's chosen currency. Alerts store prices in their own currency (USD);
 * they are converted for display only, so changing the currency never changes an alert.
 */
export async function userMoney(preferred: string | null | undefined) {
  const currency = displayCurrency(preferred);
  const table = await rates().get();
  return {
    currency,
    /** Stored cents (in `from`) to display cents; unchanged if a rate is missing. */
    show: (cents: number, from: string = SEARCH_CURRENCY) =>
      convertCents(cents, from, currency, table) ?? cents,
    /** Whether `show` really converts (false = display in the stored currency). */
    converts: (from: string = SEARCH_CURRENCY) => convertCents(100, from, currency, table) !== null,
    /** An amount the user typed (major units, their currency) to stored cents. */
    toStored: (amount: number, to: string = SEARCH_CURRENCY) =>
      convertCents(Math.round(amount * 100), currency, to, table) ?? Math.round(amount * 100),
  };
}
export type UserMoney = Awaited<ReturnType<typeof userMoney>>;

/** The cached rate table (CBAR or mock); null when no table could be loaded. */
export async function currentRates() {
  return rates()
    .get()
    .catch(() => null);
}
