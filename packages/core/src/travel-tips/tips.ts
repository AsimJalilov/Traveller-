import { foldText, textGuard, type TextGuardError } from '../discount-codes/discount-codes';
import { localDay } from '../trips/reminders';
import { AIRPORT_SEED } from '../airports/seed-data';

/**
 * Səyyah məsləhətləri: members share what they learned on a trip. Pure rules shared by web,
 * API and worker (the mobile app keeps a tested mirror of `countWords` in `apps/mobile`).
 */

export const TRAVEL_TIP_CATEGORIES = [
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
export type TravelTipCategory = (typeof TRAVEL_TIP_CATEGORIES)[number];
export const isTravelTipCategory = (v: unknown): v is TravelTipCategory =>
  typeof v === 'string' && (TRAVEL_TIP_CATEGORIES as readonly string[]).includes(v);

export const TRAVEL_TIP_LANGUAGES = ['az', 'en', 'ru', 'tr'] as const;
export type TravelTipLanguage = (typeof TRAVEL_TIP_LANGUAGES)[number];
export const isTravelTipLanguage = (v: unknown): v is TravelTipLanguage =>
  typeof v === 'string' && (TRAVEL_TIP_LANGUAGES as readonly string[]).includes(v);

export const TRAVEL_TIP_REPORT_REASONS = [
  'wrong_info',
  'dangerous',
  'ad_or_offer',
  'personal_data',
  'defamation',
  'link',
  'inappropriate',
  'other',
] as const;
export type TravelTipReportReason = (typeof TRAVEL_TIP_REPORT_REASONS)[number];

export const TRAVEL_TIP_SORTS = ['relevance', 'helpful', 'new'] as const;
export type TravelTipSort = (typeof TRAVEL_TIP_SORTS)[number];
export const isTravelTipSort = (v: unknown): v is TravelTipSort =>
  typeof v === 'string' && (TRAVEL_TIP_SORTS as readonly string[]).includes(v);

export const CITY_MIN = 2;
export const CITY_MAX = 60;
export const TITLE_MIN = 5;
export const TITLE_MAX = 80;
/** Owner, 28 Dec 2026: 150–850 words (minimum lowered from 300). */
export const BODY_MIN_WORDS = 150;
export const BODY_MAX_WORDS = 850;
/** From this count the counter warns that the end is near. */
export const BODY_WARN_WORDS = 801;
export const BODY_MAX_CHARS = 8000;
export const SEARCH_MAX_CHARS = 100;
export const SEARCH_MAX_TERMS = 8;
export const VISIT_MAX_MONTHS_BACK = 36;
export const OLD_VISIT_MONTHS = 24;
export const TIP_REPORT_DETAILS_MAX = 500;
export const TIP_DECLARATIONS = ['ownExperience', 'noPersonalData'] as const;

export const TRAVEL_TIP_LIMITS = {
  newPerDay: 3,
  publishedPerMember: 50,
  votesPerHour: 100,
  reportsPerDay: 10,
  editsPerHour: 20,
  checksPerHour: 10,
  pageSize: 20,
  cityChips: 8,
  /** Hidden tips are deleted this many days after the status change. */
  purgeHiddenDays: 180,
  excerptWords: 40,
  compactExcerptWords: 20,
  wordsPerMinute: 200,
} as const;

// ---------- Words ----------

/**
 * A word is a run of Unicode letters / marks / digits; an apostrophe or hyphen between two runs
 * keeps it one word ("o'z", "Saint-Denis", "İstanbul'da"). Punctuation, emoji and symbols
 * ("—", "…", "😀") are not words. No `Intl.Segmenter` (Hermes has none).
 */
export const WORD_RE = /[\p{L}\p{M}\p{N}]+(?:['’ʼ‐-][\p{L}\p{M}\p{N}]+)*/gu;

export function countWords(text: string): number {
  return (text.match(WORD_RE) ?? []).length;
}

export const readingMinutes = (words: number) =>
  Math.max(1, Math.ceil(words / TRAVEL_TIP_LIMITS.wordsPerMinute));

// ---------- Folding, city keys, search ----------

const RUN_RE = /[\p{L}\p{M}\p{N}]+/gu;

/** One folded token: letters and digits only ("İstanbul" → "istanbul", "Ərəb" → "ereb"). */
export const foldToken = (run: string) => foldText(run).replace(/[^\p{L}\p{N}]/gu, '');

/** Folded tokens of a text, in order (apostrophes and hyphens split: "İstanbul'da" → istanbul, da). */
export function tipTokens(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(RUN_RE)) {
    const t = foldToken(m[0]);
    if (t) out.push(t);
  }
  return out;
}

/** `searchText`: folded tokens of title, city and body, separated by spaces. */
export const tipSearchText = (t: { title: string; city: string | null; body: string }) =>
  tipTokens([t.title, t.city ?? '', t.body].join('\n')).join(' ');

/** City as typed (trimmed, inner spaces collapsed) and its key ("Parİs " → "paris"). */
export function cityKey(text: string): string {
  return foldText(text.normalize('NFC').trim())
    .replace(/[\s.\-'’]/gu, '')
    .slice(0, CITY_MAX);
}
export const cityDisplay = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ');

/**
 * Search words: folded tokens of the query, de-duplicated, at most 8. `[]` when there is
 * nothing to search for. Never returns operators, so the result is safe for `to_tsquery`.
 */
export function searchTerms(q: string | null | undefined): string[] {
  if (!q) return [];
  return [...new Set(tipTokens(q.slice(0, SEARCH_MAX_CHARS)))].slice(0, SEARCH_MAX_TERMS);
}

/** `a & b & c:*` (every word must match, the last one as a prefix); null without terms. */
export function toTsQuery(terms: readonly string[]): string | null {
  const clean = terms.map((t) => t.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (!clean.length) return null;
  return clean.map((t, i) => (i === clean.length - 1 ? `${t}:*` : t)).join(' & ');
}

/** The term a folded token matches: exact for every term, prefix for the last one. */
function tokenMatches(token: string, terms: readonly string[]): boolean {
  return terms.some((t, i) => token === t || (i === terms.length - 1 && token.startsWith(t)));
}

/** `[start, end)` ranges (UTF-16) of the words in `text` that match the search terms. */
export function highlightRanges(text: string, terms: readonly string[]): [number, number][] {
  if (!terms.length) return [];
  const out: [number, number][] = [];
  for (const m of text.matchAll(RUN_RE)) {
    const t = foldToken(m[0]);
    if (t && tokenMatches(t, terms)) out.push([m.index, m.index + m[0].length]);
  }
  return out;
}

export interface Excerpt {
  text: string;
  ranges: [number, number][];
}

/**
 * One paragraph of `words` words: the start of the body, or around the first match when
 * searching (a few words before it). "…" marks cut ends.
 */
export function excerpt(
  body: string,
  terms: readonly string[] = [],
  words: number = TRAVEL_TIP_LIMITS.excerptWords,
): Excerpt {
  const flat = body.replace(/\s+/gu, ' ').trim();
  const spans = [...flat.matchAll(WORD_RE)].map((m) => [m.index, m.index + m[0].length] as const);
  if (spans.length <= words) return { text: flat, ranges: highlightRanges(flat, terms) };
  let first = 0;
  if (terms.length) {
    const hit = highlightRanges(flat, terms)[0];
    if (hit) {
      const idx = spans.findIndex(([, e]) => e > hit[0]);
      first = Math.max(0, Math.min(idx - 8, spans.length - words));
    }
  }
  const last = Math.min(spans.length, first + words) - 1;
  const startSpan = spans[first];
  const endSpan = spans[last];
  if (!startSpan || !endSpan) return { text: flat, ranges: [] };
  const start = first === 0 ? 0 : startSpan[0];
  let text = flat.slice(start, endSpan[1]);
  if (first > 0) text = `…${text}`;
  if (last < spans.length - 1) text = `${text}…`;
  return { text, ranges: highlightRanges(text, terms) };
}

// ---------- Visa mentions, language guess ----------

const VISA_TOKENS = new Set(
  [
    'viza',
    'vizasi',
    'vizani',
    'vizaya',
    'vizada',
    'vizadan',
    'vizasiz',
    'vizalar',
    'serhed',
    'serhedde',
    'serhedi',
    'serhedden',
    'visa',
    'visas',
    'visafree',
    'border',
    'borders',
    'immigration',
    'виза',
    'визы',
    'визу',
    'визои',
    'визе',
    'визовыи',
    'безвиз',
    'безвизовыи',
    'граница',
    'границы',
    'границе',
    'границу',
    'пограничник',
    'пограничники',
    'vize',
    'vizesi',
    'vizesiz',
    'vizeyi',
    'sinir',
    'sinirda',
    'sinirdan',
    'siniri',
    'sinirinda',
    'gumruk',
  ].map(foldToken),
);

/** Visa / border tip: the category, or visa / border words in az / en / ru / tr. */
export function mentionsVisa(category: string, text: string): boolean {
  if (category === 'visa_border') return true;
  const tokens = tipTokens(text);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] ?? '';
    if (VISA_TOKENS.has(t)) return true;
    if (t === 'pasport' && tokens[i + 1]?.startsWith('nezaret')) return true;
    if (t === 'pasaport' && tokens[i + 1]?.startsWith('kontrol')) return true;
    if (t === 'passport' && tokens[i + 1] === 'control') return true;
  }
  return false;
}

/**
 * Script and letter heuristics (a hint only, never blocks): ə or az-only letter mix → az,
 * ğ/ı/ş-style letters → tr, Cyrillic → ru, plain Latin → en.
 */
export function guessTipLanguage(text: string): TravelTipLanguage | null {
  const cyr = (text.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  const lat = (text.match(/\p{Script=Latin}/gu) ?? []).length;
  if (cyr + lat < 20) return null;
  if (cyr > lat) return 'ru';
  const lower = text.toLowerCase();
  if (/ə/u.test(lower)) return 'az';
  const turkic = (lower.match(/[ğışçöü]/gu) ?? []).length;
  if (turkic / lat > 0.01) {
    const azHint = (lower.match(/\b\p{L}*[xq]\p{L}*\b/gu) ?? []).length;
    return azHint >= 2 ? 'az' : 'tr';
  }
  return 'en';
}

// ---------- Visit month ----------

/** `YYYY-MM` of a date in Baku time. */
export const bakuMonth = (now: Date) => localDay(now).slice(0, 7);

/** Whole months from `from` (YYYY-MM) to `to` (YYYY-MM). */
export function monthsBetween(from: string, to: string): number {
  const [fy = 0, fm = 0] = from.split('-').map(Number);
  const [ty = 0, tm = 0] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export const visitIso = (d: Date) => d.toISOString().slice(0, 7);

export function monthsSinceVisit(visitedMonth: Date | string, now: Date = new Date()): number {
  const v = typeof visitedMonth === 'string' ? visitedMonth.slice(0, 7) : visitIso(visitedMonth);
  return Math.max(0, monthsBetween(v, bakuMonth(now)));
}

export const isOldVisit = (visitedMonth: Date | string, now: Date = new Date()) =>
  monthsSinceVisit(visitedMonth, now) > OLD_VISIT_MONTHS;

// ---------- Validation ----------

export type TipField =
  | 'country'
  | 'city'
  | 'category'
  | 'title'
  | 'body'
  | 'visitedMonth'
  | 'language'
  | 'declarations'
  | 'terms'
  | 'details'
  | 'reason';

export type TipErrorCode =
  | 'countryRequired'
  | 'cityLength'
  | 'cityFormat'
  | 'categoryRequired'
  | 'titleRequired'
  | 'titleLength'
  | 'bodyRequired'
  | 'bodyTooShort'
  | 'bodyTooLong'
  | 'bodyTooManyChars'
  | 'visitRequired'
  | 'visitFuture'
  | 'visitTooOld'
  | 'languageRequired'
  | 'declarationsRequired'
  | 'termsRequired'
  | 'reasonRequired'
  | 'detailsLength'
  | 'off_topic'
  | Exclude<TextGuardError, 'noMoney'>;

export interface TipFieldError {
  field: TipField;
  code: TipErrorCode;
  /** The link part found (`noLinks`). */
  match?: string;
  /** Word count (`bodyTooShort` / `bodyTooLong`). */
  words?: number;
  /** Topic reason (`off_topic`). */
  reason?: TopicReason;
}

export type TopicReason =
  'travel' | 'not_travel' | 'advertising' | 'politics' | 'spam' | 'gibberish';

export interface TravelTipInput {
  countryCode: string;
  city: string | null;
  cityKey: string | null;
  category: TravelTipCategory;
  title: string;
  body: string;
  wordCount: number;
  /** `YYYY-MM`. */
  visitedMonth: string;
  language: TravelTipLanguage;
  mentionsVisa: boolean;
  searchText: string;
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const truthy = (v: unknown) => v === true || v === 'true' || v === 'on' || v === '1';

const CITY_CHARS = /^[\p{L}\p{M}\p{N} \-'’.]+$/u;

function guard(field: TipField, text: string): TipFieldError | null {
  const g = textGuard(text, { money: false, credentials: 'value' });
  if (!g || g.error === 'noMoney') return null;
  return { field, code: g.error, ...(g.match ? { match: g.match } : {}) };
}

/** Body text as stored: line breaks kept (CRLF → LF), trailing spaces trimmed. */
export const normalizeBody = (raw: string) =>
  raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gmu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export function validateVisitMonth(
  raw: unknown,
  now: Date = new Date(),
): { ok: true; month: string } | { ok: false; code: TipErrorCode } {
  const v = str(raw).trim().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return { ok: false, code: 'visitRequired' };
  const diff = monthsBetween(v, bakuMonth(now));
  if (diff < 0) return { ok: false, code: 'visitFuture' };
  if (diff > VISIT_MAX_MONTHS_BACK) return { ok: false, code: 'visitTooOld' };
  return { ok: true, month: v };
}

/**
 * The whole form in form order (country, city, category, title, body, visit, language,
 * declarations). Each field is checked for its own rules first, then for links, contacts,
 * cards, IBANs and credentials (money and sale words are allowed in tips).
 */
export function validateTravelTipInput(
  raw: Record<string, unknown>,
  now: Date = new Date(),
  opts: { edit?: boolean } = {},
): { ok: true; value: TravelTipInput } | { ok: false; errors: TipFieldError[] } {
  const errors: TipFieldError[] = [];

  const countryCode = str(raw.countryCode ?? raw.country)
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) errors.push({ field: 'country', code: 'countryRequired' });

  const cityRaw = cityDisplay(str(raw.city));
  let city: string | null = null;
  if (cityRaw) {
    const n = [...cityRaw].length;
    const g = guard('city', cityRaw);
    if (g) errors.push(g);
    else if (n < CITY_MIN || n > CITY_MAX) errors.push({ field: 'city', code: 'cityLength' });
    else if (!CITY_CHARS.test(cityRaw) || !cityKey(cityRaw))
      errors.push({ field: 'city', code: 'cityFormat' });
    else city = cityRaw;
  }

  const category = isTravelTipCategory(raw.category) ? raw.category : null;
  if (!category) errors.push({ field: 'category', code: 'categoryRequired' });

  const title = str(raw.title).trim().replace(/\s+/gu, ' ');
  if (!title) errors.push({ field: 'title', code: 'titleRequired' });
  else if ([...title].length < TITLE_MIN || [...title].length > TITLE_MAX)
    errors.push({ field: 'title', code: 'titleLength' });
  else {
    const g = guard('title', title);
    if (g) errors.push(g);
  }

  const body = normalizeBody(str(raw.body));
  const wordCount = countWords(body);
  if (!body) errors.push({ field: 'body', code: 'bodyRequired' });
  else if (body.length > BODY_MAX_CHARS) errors.push({ field: 'body', code: 'bodyTooManyChars' });
  else if (wordCount < BODY_MIN_WORDS)
    errors.push({ field: 'body', code: 'bodyTooShort', words: wordCount });
  else if (wordCount > BODY_MAX_WORDS)
    errors.push({ field: 'body', code: 'bodyTooLong', words: wordCount });
  else {
    const g = guard('body', body);
    if (g) errors.push(g);
  }

  const visit = validateVisitMonth(raw.visitedMonth, now);
  if (!visit.ok) errors.push({ field: 'visitedMonth', code: visit.code });

  const language = isTravelTipLanguage(raw.language) ? raw.language : null;
  if (!language) errors.push({ field: 'language', code: 'languageRequired' });

  if (!opts.edit) {
    const decl = raw.declarations;
    const declared = Array.isArray(decl)
      ? TIP_DECLARATIONS.every((d) => decl.includes(d))
      : decl && typeof decl === 'object'
        ? TIP_DECLARATIONS.every((d) => truthy((decl as Record<string, unknown>)[d]))
        : TIP_DECLARATIONS.every((d) => truthy(raw[`declare_${d}`]));
    if (!declared) errors.push({ field: 'declarations', code: 'declarationsRequired' });
  }

  if (errors.length || !category || !language || !visit.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      countryCode,
      city,
      cityKey: city ? cityKey(city) : null,
      category,
      title,
      body,
      wordCount,
      visitedMonth: visit.month,
      language,
      mentionsVisa: mentionsVisa(category, `${title}\n${body}`),
      searchText: tipSearchText({ title, city, body }),
    },
  };
}

export function validateTipReport(
  raw: Record<string, unknown>,
):
  | { ok: true; value: { reason: TravelTipReportReason; details: string | null } }
  | { ok: false; errors: TipFieldError[] } {
  const reason = str(raw.reason);
  if (!(TRAVEL_TIP_REPORT_REASONS as readonly string[]).includes(reason))
    return { ok: false, errors: [{ field: 'reason', code: 'reasonRequired' }] };
  const details = str(raw.details).trim();
  if ([...details].length > TIP_REPORT_DETAILS_MAX)
    return { ok: false, errors: [{ field: 'details', code: 'detailsLength' }] };
  if (details) {
    const g = guard('details', details);
    if (g) return { ok: false, errors: [g] };
  }
  return {
    ok: true,
    value: { reason: reason as TravelTipReportReason, details: details || null },
  };
}

// ---------- Ranking ----------

/** Helpful votes with age decay: `helpful / (1 + monthsSinceVisit / 12)`. */
export function tipScore(helpful: number, visitedMonth: Date | string, now: Date = new Date()) {
  return helpful / (1 + monthsSinceVisit(visitedMonth, now) / 12);
}

export interface RankableTip {
  id: string;
  helpfulCount: number;
  visitedMonth: Date;
  publishedAt: Date;
  /** `ts_rank` when searching. */
  rank?: number;
}

export function rankTips<T extends RankableTip>(
  list: readonly T[],
  sort: TravelTipSort,
  now: Date = new Date(),
): T[] {
  const relevance = (t: T) => (t.rank ?? 0) + 0.02 * Math.log1p(t.helpfulCount);
  const cmp: Record<TravelTipSort, (a: T, b: T) => number> = {
    helpful: (a, b) =>
      tipScore(b.helpfulCount, b.visitedMonth, now) -
        tipScore(a.helpfulCount, a.visitedMonth, now) ||
      b.visitedMonth.getTime() - a.visitedMonth.getTime() ||
      b.publishedAt.getTime() - a.publishedAt.getTime(),
    new: (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
    relevance: (a, b) =>
      relevance(b) - relevance(a) || b.publishedAt.getTime() - a.publishedAt.getTime(),
  };
  return [...list].sort((a, b) => cmp[sort](a, b) || a.id.localeCompare(b.id));
}

/** Default sort: relevance with a query, else most helpful; relevance needs a query. */
export function effectiveSort(sort: unknown, hasQuery: boolean): TravelTipSort {
  if (isTravelTipSort(sort) && (sort !== 'relevance' || hasQuery)) return sort;
  return hasQuery ? 'relevance' : 'helpful';
}

// ---------- Permissions ----------

export interface TipViewer {
  userId: string | null;
  isAdmin?: boolean;
  suspended?: boolean;
}

export interface TipFacts {
  authorId: string;
  status: 'published' | 'hidden';
}

export type TipDeny = 'unauthorized' | 'not_found' | 'own_tip' | 'suspended' | 'tip_hidden';
type Allow = { ok: true } | { ok: false; reason: TipDeny };

/** Published tips to everyone; hidden ones only to their author and admins. */
export const tipVisibleTo = (t: TipFacts, v: TipViewer) =>
  t.status === 'published' || (!!v.userId && (v.isAdmin === true || t.authorId === v.userId));

export function canVoteTip(t: TipFacts, v: TipViewer): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (v.suspended) return { ok: false, reason: 'suspended' };
  if (t.status !== 'published') return { ok: false, reason: 'not_found' };
  if (t.authorId === v.userId) return { ok: false, reason: 'own_tip' };
  return { ok: true };
}

export function canReportTip(t: TipFacts, v: TipViewer): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (v.suspended) return { ok: false, reason: 'suspended' };
  if (t.status !== 'published') return { ok: false, reason: 'not_found' };
  if (t.authorId === v.userId) return { ok: false, reason: 'own_tip' };
  return { ok: true };
}

/** The author edits published tips only (a hidden tip waits for the admin). */
export function canEditTip(t: TipFacts, v: TipViewer): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (t.authorId !== v.userId) return { ok: false, reason: 'not_found' };
  if (v.suspended) return { ok: false, reason: 'suspended' };
  if (t.status !== 'published') return { ok: false, reason: 'tip_hidden' };
  return { ok: true };
}

// ---------- City names ----------

/** City names of a country's airports (`Airport.city`, 4 languages), for suggestions and topic signals. */
export function countryCityNames(
  countryCode: string,
): { az: string; en: string; ru: string; tr: string }[] {
  const seen = new Set<string>();
  const out: { az: string; en: string; ru: string; tr: string }[] = [];
  for (const a of AIRPORT_SEED) {
    if (a.countryCode !== countryCode.toUpperCase()) continue;
    const k = cityKey(a.city.en);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ az: a.city.az, en: a.city.en, ru: a.city.ru, tr: a.city.tr });
  }
  return out;
}
