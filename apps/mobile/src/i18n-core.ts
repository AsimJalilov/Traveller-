import az from '@travelapp/i18n/messages/az';
import en from '@travelapp/i18n/messages/en';
import ru from '@travelapp/i18n/messages/ru';
import tr from '@travelapp/i18n/messages/tr';
import { languageName, regionName } from '@travelapp/i18n/names';

export const LOCALES = ['az', 'en', 'ru', 'tr'] as const;
export type Locale = (typeof LOCALES)[number];
export type Messages = typeof az;
export const MESSAGES: Record<Locale, Messages> = { az, en, ru, tr };

export interface PluralMessage {
  one?: string;
  few?: string;
  many?: string;
  other: string;
}

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** Device language → supported locale; Azerbaijani by default. */
export function pickLocale(deviceTags: readonly (string | null | undefined)[]): Locale {
  for (const tag of deviceTags) {
    const base = tag?.toLowerCase().split(/[-_]/)[0];
    if (isLocale(base)) return base;
  }
  return 'az';
}

export function format(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * CLDR plural category. Hermes may lack Intl.PluralRules, so the rules for our four
 * languages are written out (az/tr/en: one/other; ru: one/few/many).
 */
export function pluralCategory(locale: Locale, n: number): 'one' | 'few' | 'many' | 'other' {
  if (!Number.isInteger(n)) return 'other';
  if (locale !== 'ru') return n === 1 ? 'one' : 'other';
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'one';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
  return 'many';
}

export function plural(locale: Locale, msg: PluralMessage, count: number, vars = {}): string {
  const template = msg[pluralCategory(locale, count)] ?? msg.other;
  return format(template, { count, ...vars });
}

/** Country name in the UI language; falls back to the code where Intl is missing. */
/** Country name from the shared built-in table (Hermes has no Intl.DisplayNames). */
export function countryName(locale: Locale, code: string): string {
  return regionName(locale, code);
}

export { languageName };

/** Some engines ship without Azerbaijani month names and print "2026 M12 13"; use our own. */
const AZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avqust',
  'sentyabr',
  'oktyabr',
  'noyabr',
  'dekabr',
];

export function formatDate(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const text = d.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
    if (locale === 'az' && /M\d{2}|^\d{4}-/.test(text)) {
      return `${d.getDate()} ${AZ_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }
    return text;
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Short day + month ("21 fev"), with our own Azerbaijani months where the engine has none. */
export function formatDayMonth(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const text = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
    if (locale === 'az' && /M\d{2}|^\d{4}-|^\d+\/\d+$/.test(text))
      return `${d.getDate()} ${(AZ_MONTHS[d.getMonth()] ?? '').slice(0, 3)}`;
    return text;
  } catch {
    return iso.slice(5, 10);
  }
}

/** Short date range ("1–3 yan", "Jan 1 – 3"); falls back where the engine has no formatRange. */
export function formatDayRange(locale: Locale, fromIso: string, toIso: string): string {
  const a = new Date(fromIso);
  const b = new Date(toIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${fromIso} – ${toIso}`;
  try {
    const f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    if (typeof f.formatRange === 'function') {
      const text = f.formatRange(a, b);
      if (!(locale === 'az' && /M\d{2}|\d+\/\d+|[A-Z][a-z]{2}/.test(text))) return text;
    }
  } catch {
    /* fall through */
  }
  return `${formatDayMonth(locale, fromIso)} – ${formatDayMonth(locale, toIso)}`;
}

/** Azerbaijani short weekdays, Sunday first, for engines without az data. */
const AZ_WEEKDAYS = ['B', 'B.e', 'Ç.a', 'Ç', 'C.a', 'Cü', 'Ş'];

/** Weekday + day + month ("Fri, Jan 1", "Cü 1 yan"). */
export function formatWeekdayDayMonth(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const text = d.toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    if (locale === 'az' && /M\d{2}|^\d{4}-|\d+\/\d+|[A-Z][a-z]{2}/.test(text))
      return `${AZ_WEEKDAYS[d.getUTCDay()] ?? ''} ${formatDayMonth(locale, iso)}`.trim();
    return text;
  } catch {
    return formatDayMonth(locale, iso);
  }
}

/** Whole dollars, e.g. "$129" (integer cents in). */
/** Amount in any currency ("450 ₼", "$90", "€85"). */
export function formatMoney(locale: Locale, cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)} ${currency}`;
  }
}

/** "+68 ₼" / "−68 ₼". */
export function formatSignedMoney(locale: Locale, cents: number, currency: string): string {
  const abs = formatMoney(locale, Math.abs(cents), currency);
  return cents > 0 ? `+${abs}` : cents < 0 ? `−${abs}` : abs;
}

export function formatUsd(locale: Locale, cents: number): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(cents / 100);
  } catch {
    return `$${Math.round(cents / 100)}`;
  }
}

export function formatDateTime(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/** YYYY-MM-DD in local time, `days` from today. */
export function isoDayFromToday(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function formatTime(locale: Locale, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toISOString().slice(11, 16);
  }
}
