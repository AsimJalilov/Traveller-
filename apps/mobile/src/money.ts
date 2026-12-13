import type { Locale } from './i18n-core';

/** Formats minor units in any ISO currency for the given UI locale. */
export function formatMinor(locale: Locale, minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}
