import { DEFAULT_LOCALE, type Locale } from './locales';

/** Plural forms (CLDR categories). `other` is required; ru uses one/few/many. */
export interface PluralMessage {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

export function isPluralMessage(value: unknown): value is PluralMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PluralMessage).other === 'string' &&
    Object.keys(value).every((k) => ['zero', 'one', 'two', 'few', 'many', 'other'].includes(k))
  );
}

/** Replace `{name}` placeholders. Unknown placeholders are left as-is so missing vars are visible. */
export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

/** Choose the right plural form, then fill `{count}` and other placeholders. */
export function plural(
  locale: Locale,
  message: PluralMessage,
  count: number,
  vars: Record<string, string | number> = {},
): string {
  const category = new Intl.PluralRules(locale).select(count) as keyof PluralMessage;
  const template = message[category] ?? message.other;
  return format(template, { count: formatNumber(locale, count), ...vars });
}

// az is supported by ICU, but fall back defensively for runtimes with small ICU data.
function intlLocale(locale: Locale): string[] {
  return [locale, DEFAULT_LOCALE, 'en'];
}

export function formatNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

/** Money is stored in minor units (cents). */
export function formatMoney(locale: Locale, amountCents: number, currency: string): string {
  const value = amountCents / 100;
  return new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export function formatDate(
  locale: Locale,
  date: Date,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' },
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: 'UTC', ...options }).format(date);
}

/** Short date range in the locale's own order ("Jan 1 – 3", "1–3 yan", "30 янв. – 1 февр."). */
export function formatDateRange(locale: Locale, from: Date, to: Date): string {
  const f = new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  return typeof f.formatRange === 'function'
    ? f.formatRange(from, to)
    : `${f.format(from)} – ${f.format(to)}`;
}

/** "today", "yesterday", "3 days ago" — in the user's language. */
export function formatDaysAgo(locale: Locale, days: number): string {
  return new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' }).format(
    -Math.abs(days),
    'day',
  );
}

/** "5 minutes ago", "2 hours ago", "yesterday" — for recent events. */
export function formatTimeAgo(locale: Locale, date: Date, now: Date = new Date()): string {
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  const minutes = Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return rtf.format(-hours, 'hour');
  return rtf.format(-Math.round(hours / 24), 'day');
}

/** Short symbol for a currency in this language ("₼", "$", "€"; else the code). */
export function currencySymbol(locale: Locale, currency: string): string {
  const part = new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(0)
    .find((p) => p.type === 'currency');
  return part?.value ?? currency;
}

/** Spoken currency names (az) that decide the vowel harmony of a suffix after an amount. */
const AZ_CURRENCY_WORD: Record<string, string> = {
  AZN: 'manat',
  USD: 'dollar',
  EUR: 'avro',
  GEL: 'lari',
  TRY: 'lirə',
  RUB: 'rubl',
};
const AZ_BACK_VOWELS = 'aıou';
const AZ_VOWELS = 'aıoueəiöü';

/** Azerbaijani ablative suffix for a word by vowel harmony: "-dan" after a, ı, o, u; else "-dən". */
export function azAblative(word: string): '-dan' | '-dən' {
  const lower = word.toLocaleLowerCase('az');
  for (let i = lower.length - 1; i >= 0; i--) {
    const ch = lower[i] ?? '';
    if (AZ_VOWELS.includes(ch)) return AZ_BACK_VOWELS.includes(ch) ? '-dan' : '-dən';
  }
  return '-dən';
}

/**
 * "From an amount" in one consistent form: in Azerbaijani the formatted amount gets the ablative
 * suffix of the currency's spoken name ("420 ₼-dan", "₾-dən"); other languages keep the amount
 * as is (their templates carry "from" / "от" around it).
 */
export function amountFrom(locale: Locale, amountText: string, currency: string): string {
  if (locale !== 'az') return amountText;
  return `${amountText}${azAblative(AZ_CURRENCY_WORD[currency] ?? currency)}`;
}
