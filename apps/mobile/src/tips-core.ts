import { format, type Messages } from './i18n-core';

/**
 * Səyyah məsləhətləri on the phone: the word counter mirrors core `countWords` (tested against
 * it). Hermes supports `u`-flag Unicode property escapes (checked with hermesc); there is no
 * Intl.Segmenter, so words are runs of letters / marks / digits joined by an apostrophe or hyphen.
 */
export const BODY_MIN_WORDS = 150;
export const BODY_MAX_WORDS = 850;
export const BODY_WARN_WORDS = 801;
export const TITLE_MAX = 80;
export const SEARCH_MAX_CHARS = 100;

const WORD_RE = /[\p{L}\p{M}\p{N}]+(?:['’ʼ‐-][\p{L}\p{M}\p{N}]+)*/gu;

export function countWords(text: string): number {
  return (text.match(WORD_RE) ?? []).length;
}

export type WordBand = 'short' | 'ok' | 'warn' | 'over';
export function wordBand(n: number): WordBand {
  if (n < BODY_MIN_WORDS) return 'short';
  if (n < BODY_WARN_WORDS) return 'ok';
  if (n <= BODY_MAX_WORDS) return 'warn';
  return 'over';
}

/** "{n} / 850 söz · daha {k} söz" etc. */
export function wordCounterText(t: Messages['tips'], n: number): string {
  const b = wordBand(n);
  const extra =
    b === 'short'
      ? format(t.form.wordsNeed, { count: BODY_MIN_WORDS - n })
      : b === 'ok'
        ? t.form.wordsEnough
        : b === 'warn'
          ? format(t.form.wordsLeft, { count: BODY_MAX_WORDS - n })
          : format(t.form.wordsOver, { count: n - BODY_MAX_WORDS });
  return `${format(t.form.words, { count: n })} · ${extra}`;
}

export const TIP_CATEGORIES = [
  'transport',
  'money',
  'safety',
  'scams',
  'food',
  'stay',
  'sights',
  'connectivity',
  'visa_border',
  'other',
] as const;
export type TipCategory = (typeof TIP_CATEGORIES)[number];
export const TIP_LANGUAGES = ['az', 'en', 'ru', 'tr'] as const;
export type TipLanguage = (typeof TIP_LANGUAGES)[number];
export const TIP_REPORT_REASONS = [
  'wrong_info',
  'dangerous',
  'ad_or_offer',
  'personal_data',
  'defamation',
  'link',
  'inappropriate',
  'other',
] as const;
export type TipReportReason = (typeof TIP_REPORT_REASONS)[number];
export type TipSort = 'relevance' | 'helpful' | 'new';

export interface TipFieldError {
  field: string;
  code: string;
  match?: string;
  words?: number;
  reason?: string;
}

/** Words for one field error (same wording as the web). */
export function tipFieldErrorText(
  t: Messages['tips'],
  e: TipFieldError,
  countryName: string,
): string {
  if (e.code === 'off_topic') {
    const r = (
      e.reason && e.reason !== 'travel' ? e.reason : 'not_travel'
    ) as keyof Messages['tips']['topic'];
    return format(t.topic[r] ?? t.topic.not_travel, { country: countryName });
  }
  if (e.code === 'bodyTooShort')
    return format(t.errors.bodyTooShort, {
      count: e.words ?? 0,
      need: BODY_MIN_WORDS - (e.words ?? 0),
    });
  if (e.code === 'bodyTooLong')
    return format(t.errors.bodyTooLong, {
      count: e.words ?? 0,
      over: (e.words ?? 0) - BODY_MAX_WORDS,
    });
  if (e.code === 'noLinks') return format(t.errors.noLinks, { match: e.match ?? '' });
  return (t.errors as Record<string, string>)[e.code] ?? t.errors.actionError;
}

const CODE_KEYS: Record<string, keyof Messages['tips']['errors']> = {
  rate_limited: 'rateLimited',
  daily_limit: 'dailyLimit',
  phone_required: 'phoneRequired',
  name_required: 'nameRequired',
  terms_required: 'termsRequired',
  suspended: 'suspended',
  own_tip: 'ownTip',
  already_reported: 'alreadyReported',
  not_found: 'gone',
  tip_hidden: 'tipHidden',
  published_limit: 'publishedLimit',
  network: 'network',
};

export function tipCodeText(t: Messages['tips'], code: string | undefined): string {
  const k = code ? CODE_KEYS[code] : undefined;
  return k ? t.errors[k] : t.errors.actionError;
}

/** Text split into plain / highlighted parts from `[start, end)` ranges. */
export function highlightParts(
  text: string,
  ranges: readonly [number, number][],
): { text: string; mark: boolean }[] {
  const out: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a < at) continue;
    if (a > at) out.push({ text: text.slice(at, a), mark: false });
    out.push({ text: text.slice(a, b), mark: true });
    at = b;
  }
  if (at < text.length) out.push({ text: text.slice(at), mark: false });
  return out;
}

/** Status words for a hidden tip (author). */
export function tipStatusText(t: Messages['tips'], reason: string | null): string {
  if (reason === 'auto') return t.status.autoHidden;
  if (reason === 'admin:suspended') return t.status.suspendedNote;
  const key = reason?.startsWith('admin:') ? reason.slice(6) : '';
  const words = (t.reportReasons as Record<string, string>)[key] ?? t.reportReasons.other;
  return format(t.status.adminHidden, { reason: words });
}
