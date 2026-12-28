import { z } from 'zod';
import { chatRisks } from '../buddy/chat';
import { findLink, endsWithTld } from '../text/links';
import { addDays } from '../travel/money';
import { localDay } from '../trips/reminders';
import type { FieldErrors } from '../admin/admin';

/**
 * Endirim kodları: members share promo codes they won't use. Only transferable promo codes, no
 * links in any form, no money. The brand is free text (no brand list), grouped by `brandKey`.
 */

export const DISCOUNT_CODE_CATEGORIES = ['hotel', 'airline', 'tour', 'bus', 'train'] as const;
export type DiscountCodeCategory = (typeof DISCOUNT_CODE_CATEGORIES)[number];
export const isDiscountCodeCategory = (v: unknown): v is DiscountCodeCategory =>
  typeof v === 'string' && (DISCOUNT_CODE_CATEGORIES as readonly string[]).includes(v);

export const DISCOUNT_CODE_KINDS = ['public', 'single_use'] as const;
export type DiscountCodeKind = (typeof DISCOUNT_CODE_KINDS)[number];

export const DISCOUNT_CODE_STATUSES = [
  'pending',
  'published',
  'rejected',
  'hidden',
  'withdrawn',
  'expired',
  'claimed',
] as const;
export type DiscountCodeStatus = (typeof DISCOUNT_CODE_STATUSES)[number];

export const DISCOUNT_REPORT_REASONS = [
  'not_transferable',
  'personal_data',
  'scam',
  'sale',
  'link',
  'takedown',
  'inappropriate',
  'other',
] as const;
export type DiscountReportReason = (typeof DISCOUNT_REPORT_REASONS)[number];

export const DISCOUNT_SORTS = ['best', 'newest', 'expiring', 'percent'] as const;
export type DiscountSort = (typeof DISCOUNT_SORTS)[number];
export const isDiscountSort = (v: unknown): v is DiscountSort =>
  typeof v === 'string' && (DISCOUNT_SORTS as readonly string[]).includes(v);

export const DISCOUNT_CODE_LIMITS = {
  /** Active (pending or published) codes per user. */
  activePerUser: 20,
  newPerDay: 5,
  /** Single-use claims per rolling 7 days. */
  claimsPerWeek: 3,
  claimWindowDays: 7,
  /** First codes of a user wait for an admin. */
  premoderatedFirst: 3,
  maxDaysAhead: 365,
  feedbackDays: 30,
  /** Ended codes (expired, withdrawn, rejected, claimed) are deleted after this. */
  purgeDays: 180,
  expiringNoticeDays: 3,
  pageSize: 20,
  brandChips: 8,
} as const;

export const BRAND_MIN = 2;
export const BRAND_MAX = 40;
export const CODE_MIN = 3;
export const CODE_MAX = 40;
export const CONDITIONS_MIN = 10;
export const CONDITIONS_MAX = 300;
export const REPORT_DETAILS_MAX = 500;
export const PERCENT_MIN = 1;
export const PERCENT_MAX = 90;

/** Statuses that keep a code "active" for limits and the duplicate check. */
export const ACTIVE_STATUSES = ['pending', 'published'] as const;
/** Statuses that end a code; rows are purged 180 days after `statusChangedAt`. */
export const ENDED_STATUSES = ['expired', 'withdrawn', 'rejected', 'claimed'] as const;

// ---------- Brand ----------

/** Lower-case Azerbaijani / Turkish letters folded to plain Latin for grouping and search. */
const FOLD: Record<string, string> = { ə: 'e', ı: 'i', ş: 's', ç: 'c', ğ: 'g', ö: 'o', ü: 'u' };

/** Case- and diacritic-insensitive form for search and grouping ("Qatar Yolları" → "qatar yollari"). */
export function foldText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[əışçğöü]/g, (c) => FOLD[c] ?? c)
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/**
 * Brand as shown (trimmed, inner spaces collapsed) and its key: folded, without spaces, `.`, `-`
 * and `&`. "AZAL" / "azal" / " Azal " → `azal`; "A-Jet" / "AJet" → `ajet`.
 */
export function normalizeBrand(text: string): { display: string; key: string } {
  const display = text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const key = foldText(display)
    .replace(/[\s.\-&]/gu, '')
    .slice(0, BRAND_MAX);
  return { display, key };
}

/** Search text the same way as brand keys and conditions are compared. */
export const searchKey = (q: string) => foldText(q).replace(/[\s.\-&]/gu, '');

const BRAND_CHARS = /^[\p{L}\p{M}\p{N} &\-.'’]+$/u;

// ---------- Text guards ----------

export type TextGuardError =
  'noLinks' | 'noContact' | 'noMoney' | 'noCard' | 'noIban' | 'noCredentials';

export function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** 13–19 digits (spaces or hyphens allowed between them) that pass Luhn. */
export function hasCardNumber(text: string): boolean {
  for (const m of text.matchAll(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g)) {
    const digits = m[0].replace(/\D/g, '');
    // Runs of one digit ("0000000000000") are not cards.
    if (luhnValid(digits) && !/^(\d)\1+$/.test(digits)) return true;
  }
  return false;
}

function ibanValid(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

/** An IBAN (country code, check digits, 11–30 more; spaces every 4 allowed) with a valid checksum. */
export function hasIban(text: string): boolean {
  const upper = text.toUpperCase();
  for (const m of upper.matchAll(/(?<![A-Z0-9])[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){11,30}(?![A-Z0-9])/g)) {
    const compact = m[0].replace(/\s/g, '');
    for (let len = Math.min(34, compact.length); len >= 15; len--)
      if (ibanValid(compact.slice(0, len))) return true;
  }
  return false;
}

/** A phone number: 7+ digits with spaces, hyphens, brackets or "+" between (year ranges excluded). */
export function hasPhone(text: string): boolean {
  const cleaned = text.replace(/(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}/g, ' ');
  for (const m of cleaned.matchAll(/\+?\(?\d[\d\s\-()]{5,}\d/g))
    if (m[0].replace(/\D/g, '').length >= 7) return true;
  return false;
}

/** E-mail written out without "@" ("ali at gmail", "ali [at] mail"). A real "@" is a link. */
const SPELLED_EMAIL =
  /(?<![\p{L}\p{N}])(?:[([{]\s*at\s*[)\]}]|at\s+(?:gmail|mail|yandex|outlook|hotmail|yahoo|icloud|proton))|(?<![\p{L}\p{N}])(?:gmail|yandex|hotmail|outlook|icloud|protonmail)(?![\p{L}])|e-?po[çc]t\s*:|e-?mail\s*:|почт\p{L}*\s*:/iu;

const CREDENTIAL_WORD =
  '(?<![\\p{L}\\p{N}])(?:login\\p{L}{0,3}|password\\p{L}{0,2}|passcode|parol\\p{L}{0,3}|şifr[əe]\\p{L}{0,4}|sifre\\p{L}{0,3}|пароль|парол\\p{L}{0,3}|логин\\p{L}{0,3}|pin(?:\\s*kod\\p{L}*)?)(?![\\p{L}\\p{N}])';

/** Any credential word ("şifrə", "pin kodu", "login"). */
const CREDENTIALS = new RegExp(CREDENTIAL_WORD, 'iu');

/**
 * A credential word followed by an actual value: "şifrə: hotel2024", "pin 1234",
 * "password = abcd", "Wi-Fi şifrəsi: qwerty." Advice that only names the word
 * ("pin kodunu heç kimə deməyin", "Wi-Fi şifrəsini resepsiyadan soruşun") does not match.
 */
const CREDENTIAL_VALUE = new RegExp(
  `${CREDENTIAL_WORD}(?:\\s*[:=—–-]\\s*|\\s+(?:is|olaraq|budur|şudur|это)\\s+|\\s+)(?=\\S*\\d)\\S{4,}` +
    `|${CREDENTIAL_WORD}\\s*=\\s*\\S{3,}` +
    `|${CREDENTIAL_WORD}\\s*:\\s*[^\\s.,;!?]{3,}(?=\\s*(?:[.,;!?)]|$))`,
  'imu',
);

/** Selling or swapping, in az/en/ru/tr (on top of the chat money patterns). */
const SALE =
  /(?<![\p{L}\p{N}])(?:satıram|satılır|satış\p{L}*|satiram|satilir|satılık|satıyorum|dəyişirəm|dəyişərəm|barter|takas|for\s+sale|selling|sell|swap|продаю|продам|продаж\p{L}*|обмен\p{L}*|обменяю)(?![\p{L}\p{N}])/iu;

export interface GuardOptions {
  /** Pointer phrases (default on). */
  pointers?: boolean;
  /** Money / sale guards (default on). Traveller tips turn them off: "nağd 50 lari saxlayın". */
  money?: boolean;
  /**
   * Credential guard: 'word' (default) refuses any credential word; 'value' refuses only a
   * credential word with a value next to it, so tips can say "pin kodunu heç kimə deməyin".
   */
  credentials?: 'word' | 'value';
}

/** First guard that fails, with the matched link part for `noLinks`. */
export function textGuard(
  text: string,
  opts: GuardOptions = {},
): { error: TextGuardError; match?: string } | null {
  const link = findLink(text, { pointers: opts.pointers ?? true });
  if (link) return { error: 'noLinks', match: link };
  if (hasCardNumber(text)) return { error: 'noCard' };
  if (hasIban(text)) return { error: 'noIban' };
  if (hasPhone(text) || SPELLED_EMAIL.test(text)) return { error: 'noContact' };
  const credentials = (opts.credentials ?? 'word') === 'value' ? CREDENTIAL_VALUE : CREDENTIALS;
  if (credentials.test(text)) return { error: 'noCredentials' };
  if ((opts.money ?? true) && (chatRisks(text).includes('money') || SALE.test(text)))
    return { error: 'noMoney' };
  return null;
}

// ---------- Input ----------

export const DECLARATIONS = ['transferable', 'notPaid', 'free'] as const;

export interface DiscountCodeInput {
  category: DiscountCodeCategory;
  brand: string;
  brandKey: string;
  code: string;
  validUntil: string; // YYYY-MM-DD
  percent: number;
  conditions: string;
  kind: DiscountCodeKind;
  /** The code ends in a TLD after a separator (`BAKU-AZ`): published only after an admin looks. */
  tldLikeCode: boolean;
}

export type DiscountFieldErrors = FieldErrors;

/** Today's day for expiry checks (Asia/Baku, as other day-based rules). */
export const discountToday = (now: Date = new Date()) => localDay(now);

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const truthy = (v: unknown) => v === true || v === 'true' || v === 'on' || v === '1';

export function validateBrand(raw: unknown):
  | { ok: true; display: string; key: string }
  | {
      ok: false;
      error: string;
      match?: string;
    } {
  const { display, key } = normalizeBrand(str(raw));
  if (display === '') return { ok: false, error: 'brandRequired' };
  if ([...display].length < BRAND_MIN || [...display].length > BRAND_MAX)
    return { ok: false, error: 'brandLength' };
  // Links first, so "Booking.com" gets the link message (not a character error). Pointer words
  // are off: "Bio Hotels" or "DM Tours" are names, not pointers.
  const g = textGuard(display, { pointers: false });
  if (g) return { ok: false, error: g.error, match: g.match };
  if (!BRAND_CHARS.test(display) || key.length === 0) return { ok: false, error: 'brandFormat' };
  return { ok: true, display, key };
}

export function validateCode(raw: unknown):
  | { ok: true; code: string; tldLike: boolean }
  | {
      ok: false;
      error: string;
      match?: string;
    } {
  const text = str(raw);
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'codeLength' };
  // Spaces are never removed silently: that could change the code.
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) return { ok: false, error: 'codeFormat' };
  if (trimmed.length < CODE_MIN || trimmed.length > CODE_MAX)
    return { ok: false, error: 'codeLength' };
  const code = trimmed.toUpperCase();
  if (/^\d{13,19}$/.test(code.replace(/[-_]/g, '')) && hasCardNumber(code.replace(/[-_]/g, '')))
    return { ok: false, error: 'noCard' };
  const link = findLink(code, { pointers: false });
  if (link) return { ok: false, error: 'noLinks', match: link };
  return { ok: true, code, tldLike: endsWithTld(code) };
}

export function validateConditions(raw: unknown):
  | { ok: true; text: string }
  | {
      ok: false;
      error: string;
      match?: string;
    } {
  const text = str(raw)
    .trim()
    .replace(/[ \t]+/g, ' ');
  if (text === '') return { ok: false, error: 'conditionsRequired' };
  if ([...text].length < CONDITIONS_MIN || [...text].length > CONDITIONS_MAX)
    return { ok: false, error: 'conditionsLength' };
  const g = textGuard(text);
  if (g) return { ok: false, error: g.error, match: g.match };
  return { ok: true, text };
}

export function validateExpiry(
  raw: unknown,
  now: Date = new Date(),
  opts: { max?: string } = {},
): { ok: true; day: string } | { ok: false; error: string } {
  const v = str(raw).trim();
  if (v === '') return { ok: false, error: 'expiryRequired' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)))
    return { ok: false, error: 'expiryRequired' };
  if (new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v)
    return { ok: false, error: 'expiryRequired' };
  const today = discountToday(now);
  if (v < today) return { ok: false, error: 'expiryPast' };
  const max = opts.max ?? addDays(today, DISCOUNT_CODE_LIMITS.maxDaysAhead);
  if (v > max) return { ok: false, error: 'expiryTooFar' };
  return { ok: true, day: v };
}

export function validatePercent(
  raw: unknown,
): { ok: true; n: number } | { ok: false; error: string } {
  const v = str(raw).trim().replace(/\s*%$/, '');
  if (v === '') return { ok: false, error: 'percentRequired' };
  if (!/^-?\d+(?:[.,]\d+)?$/.test(v)) return { ok: false, error: 'percentInteger' };
  const n = Number(v.replace(',', '.'));
  if (!Number.isInteger(n)) return { ok: false, error: 'percentInteger' };
  if (n < PERCENT_MIN || n > PERCENT_MAX) return { ok: false, error: 'percentRange' };
  return { ok: true, n };
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: DiscountFieldErrors; matches: Record<string, string> };

/**
 * The whole form, in form order: category, brand, code, validUntil, percent, conditions, kind,
 * declarations. Errors are `{ field: code }` (codes listed in the spec); `matches` holds the
 * part a `noLinks` error found.
 */
export function validateDiscountCodeInput(
  raw: Record<string, unknown>,
  now: Date = new Date(),
): ValidationResult<DiscountCodeInput> {
  const errors: DiscountFieldErrors = {};
  const matches: Record<string, string> = {};
  const category = isDiscountCodeCategory(raw.category) ? raw.category : null;
  if (!category) errors.category = 'categoryRequired';
  const brand = validateBrand(raw.brand);
  if (!brand.ok) {
    errors.brand = brand.error;
    if (brand.match) matches.brand = brand.match;
  }
  const code = validateCode(raw.code);
  if (!code.ok) {
    errors.code = code.error;
    if (code.match) matches.code = code.match;
  }
  const expiry = validateExpiry(raw.validUntil, now);
  if (!expiry.ok) errors.validUntil = expiry.error;
  const percent = validatePercent(raw.percent);
  if (!percent.ok) errors.percent = percent.error;
  const conditions = validateConditions(raw.conditions);
  if (!conditions.ok) {
    errors.conditions = conditions.error;
    if (conditions.match) matches.conditions = conditions.match;
  }
  const kindRaw = str(raw.kind) || 'public';
  const kind = (DISCOUNT_CODE_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as DiscountCodeKind)
    : null;
  if (!kind) errors.kind = 'invalid';
  const decl = raw.declarations;
  const declared = Array.isArray(decl)
    ? DECLARATIONS.every((d) => decl.includes(d))
    : decl && typeof decl === 'object'
      ? DECLARATIONS.every((d) => truthy((decl as Record<string, unknown>)[d]))
      : DECLARATIONS.every((d) => truthy(raw[`declare_${d}`]));
  if (!declared) errors.declarations = 'declarationsRequired';
  if (
    Object.keys(errors).length ||
    !category ||
    !brand.ok ||
    !code.ok ||
    !expiry.ok ||
    !percent.ok ||
    !conditions.ok ||
    !kind
  )
    return { ok: false, errors, matches };
  return {
    ok: true,
    data: {
      category,
      brand: brand.display,
      brandKey: brand.key,
      code: code.code,
      validUntil: expiry.day,
      percent: percent.n,
      conditions: conditions.text,
      kind,
      tldLikeCode: code.tldLike,
    },
  };
}

/** Zod form of the same rules (for callers that compose schemas). */
export function discountCodeInputSchema(now: Date = new Date()) {
  return z.record(z.string(), z.unknown()).transform((raw, ctx) => {
    const r = validateDiscountCodeInput(raw, now);
    if (r.ok) return r.data;
    for (const [field, code] of Object.entries(r.errors))
      ctx.addIssue({ code: 'custom', path: [field], message: code });
    return z.NEVER;
  });
}

/** Fields a poster may change: brand, percent, conditions, expiry before the first reveal; afterwards only an earlier expiry. */
export function validateDiscountCodeEdit(
  raw: Record<string, unknown>,
  current: { validUntil: string; revealed: boolean },
  now: Date = new Date(),
): ValidationResult<{
  brand?: string;
  brandKey?: string;
  percent?: number;
  conditions?: string;
  validUntil: string;
}> {
  const errors: DiscountFieldErrors = {};
  const matches: Record<string, string> = {};
  if (current.revealed) {
    for (const f of ['brand', 'percent', 'conditions'] as const)
      if (raw[f] !== undefined) errors[f] = 'lockedAfterReveal';
    const exp = validateExpiry(raw.validUntil ?? current.validUntil, now, {
      max: current.validUntil,
    });
    if (!exp.ok) errors.validUntil = exp.error === 'expiryTooFar' ? 'lockedAfterReveal' : exp.error;
    if (Object.keys(errors).length || !exp.ok) return { ok: false, errors, matches };
    return { ok: true, data: { validUntil: exp.day } };
  }
  const brand = validateBrand(raw.brand);
  if (!brand.ok) {
    errors.brand = brand.error;
    if (brand.match) matches.brand = brand.match;
  }
  const percent = validatePercent(raw.percent);
  if (!percent.ok) errors.percent = percent.error;
  const conditions = validateConditions(raw.conditions);
  if (!conditions.ok) {
    errors.conditions = conditions.error;
    if (conditions.match) matches.conditions = conditions.match;
  }
  const exp = validateExpiry(raw.validUntil, now);
  if (!exp.ok) errors.validUntil = exp.error;
  if (!brand.ok || !percent.ok || !conditions.ok || !exp.ok) return { ok: false, errors, matches };
  return {
    ok: true,
    data: {
      brand: brand.display,
      brandKey: brand.key,
      percent: percent.n,
      conditions: conditions.text,
      validUntil: exp.day,
    },
  };
}

export interface ReportInputResult {
  reason: DiscountReportReason;
  details: string | null;
}

export function validateDiscountReport(
  raw: Record<string, unknown>,
):
  | { ok: true; data: ReportInputResult }
  | { ok: false; errors: DiscountFieldErrors; matches: Record<string, string> } {
  const reason = str(raw.reason);
  if (!(DISCOUNT_REPORT_REASONS as readonly string[]).includes(reason))
    return { ok: false, errors: { reason: 'reasonRequired' }, matches: {} };
  const details = str(raw.details).trim();
  if ([...details].length > REPORT_DETAILS_MAX)
    return { ok: false, errors: { details: 'detailsLength' }, matches: {} };
  if (details) {
    const g = textGuard(details);
    if (g)
      return {
        ok: false,
        errors: { details: g.error },
        matches: g.match ? { details: g.match } : {},
      };
  }
  return { ok: true, data: { reason: reason as DiscountReportReason, details: details || null } };
}

// ---------- Moderation ----------

export function needsPremoderation(i: { publishedCount: number; tldLikeCode: boolean }): boolean {
  return i.publishedCount < DISCOUNT_CODE_LIMITS.premoderatedFirst || i.tldLikeCode;
}

// ---------- Feedback, staleness, ranking ----------

export interface FeedbackRow {
  result: 'worked' | 'failed';
  updatedAt: Date;
}

export interface FeedbackSummary {
  worked: number;
  failed: number;
  /** Last "worked" answer in the window, if any. */
  lastWorkedAt: Date | null;
}

export function feedbackSummary(
  rows: readonly FeedbackRow[],
  now: Date = new Date(),
): FeedbackSummary {
  const since = now.getTime() - DISCOUNT_CODE_LIMITS.feedbackDays * 86_400_000;
  let worked = 0;
  let failed = 0;
  let lastWorkedAt: Date | null = null;
  for (const r of rows) {
    if (r.updatedAt.getTime() < since) continue;
    if (r.result === 'worked') {
      worked++;
      if (!lastWorkedAt || r.updatedAt > lastWorkedAt) lastWorkedAt = r.updatedAt;
    } else failed++;
  }
  return { worked, failed, lastWorkedAt };
}

/** ≥ 3 "failed" in 30 days, more failed than worked, and no "worked" in the last 7 days. */
export function isStale(s: FeedbackSummary, now: Date = new Date()): boolean {
  if (s.failed < 3 || s.failed <= s.worked) return false;
  return !s.lastWorkedAt || now.getTime() - s.lastWorkedAt.getTime() > 7 * 86_400_000;
}

export interface RankableCode {
  id: string;
  status: DiscountCodeStatus;
  kind: DiscountCodeKind;
  claimedById: string | null;
  validUntil: string; // YYYY-MM-DD
  percent: number;
  publishedAt: Date | null;
  createdAt: Date;
  summary: FeedbackSummary;
}

/** Listed: published, not expired, and not a claimed single-use code. */
export function isListed(
  c: Pick<RankableCode, 'status' | 'kind' | 'claimedById' | 'validUntil'>,
  now: Date = new Date(),
): boolean {
  if (c.status !== 'published') return false;
  if (c.kind === 'single_use' && c.claimedById) return false;
  return c.validUntil >= discountToday(now);
}

/** Lower-bound style score: more "worked" answers rank higher, "failed" ones pull down. */
const bestScore = (s: FeedbackSummary) =>
  (s.worked + 1) / (s.worked + s.failed + 2) + s.worked * 0.01;

export function rankCodes<T extends RankableCode>(
  list: readonly T[],
  sort: DiscountSort,
  now: Date = new Date(),
): T[] {
  const time = (c: T) => (c.publishedAt ?? c.createdAt).getTime();
  const cmp: Record<DiscountSort, (a: T, b: T) => number> = {
    best: (a, b) => bestScore(b.summary) - bestScore(a.summary) || time(b) - time(a),
    newest: (a, b) => time(b) - time(a),
    expiring: (a, b) => a.validUntil.localeCompare(b.validUntil) || time(b) - time(a),
    percent: (a, b) => b.percent - a.percent || time(b) - time(a),
  };
  return list
    .filter((c) => isListed(c, now))
    .map((c) => ({ c, stale: isStale(c.summary, now) }))
    .sort(
      (x, y) =>
        Number(x.stale) - Number(y.stale) || cmp[sort](x.c, y.c) || x.c.id.localeCompare(y.c.id),
    )
    .map((x) => x.c);
}

// ---------- Permissions ----------

export interface Viewer {
  userId: string | null;
  isAdmin?: boolean;
  suspended?: boolean;
}

export interface CodeFacts {
  ownerId: string;
  status: DiscountCodeStatus;
  kind: DiscountCodeKind;
  claimedById: string | null;
  validUntil: string;
  revealedByViewer: boolean;
}

export type DenyReason =
  | 'unauthorized'
  | 'not_found'
  | 'own_code'
  | 'wrong_kind'
  | 'already_claimed'
  | 'suspended'
  | 'not_revealed';

type Allow = { ok: true } | { ok: false; reason: DenyReason };

/** Who may see the code text: the poster, a revealer of a public code, the claimant, admins. */
export function canSeeCode(c: CodeFacts, v: Viewer): boolean {
  if (!v.userId) return false;
  if (v.isAdmin) return true;
  if (c.ownerId === v.userId) return true;
  if (c.kind === 'single_use') return c.claimedById === v.userId;
  return c.revealedByViewer;
}

export function canReveal(c: CodeFacts, v: Viewer, now: Date = new Date()): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (c.ownerId === v.userId) return { ok: true };
  if (!isListed(c, now)) return { ok: false, reason: 'not_found' };
  if (c.kind !== 'public') return { ok: false, reason: 'wrong_kind' };
  return { ok: true };
}

export function canClaim(c: CodeFacts, v: Viewer, now: Date = new Date()): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (v.suspended) return { ok: false, reason: 'suspended' };
  if (c.ownerId === v.userId) return { ok: false, reason: 'own_code' };
  if (c.kind !== 'single_use') return { ok: false, reason: 'wrong_kind' };
  if (c.claimedById)
    return { ok: false, reason: c.claimedById === v.userId ? 'own_code' : 'already_claimed' };
  if (!isListed(c, now)) return { ok: false, reason: 'not_found' };
  return { ok: true };
}

/** Feedback only after a reveal or claim; never on your own code. */
export function canGiveFeedback(c: CodeFacts, v: Viewer): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (v.suspended) return { ok: false, reason: 'suspended' };
  if (c.ownerId === v.userId) return { ok: false, reason: 'own_code' };
  const got = c.kind === 'single_use' ? c.claimedById === v.userId : c.revealedByViewer;
  return got ? { ok: true } : { ok: false, reason: 'not_revealed' };
}

export function canReport(c: CodeFacts, v: Viewer): Allow {
  if (!v.userId) return { ok: false, reason: 'unauthorized' };
  if (c.ownerId === v.userId) return { ok: false, reason: 'own_code' };
  return { ok: true };
}

/** Poster edits: everything editable while nobody revealed it; afterwards only shorten or withdraw. */
export function canEdit(c: { ownerId: string; status: DiscountCodeStatus }, v: Viewer): boolean {
  return (
    !!v.userId && c.ownerId === v.userId && (c.status === 'pending' || c.status === 'published')
  );
}

/** "S P R I N G 2 5": a code read out character by character. */
export const spacedCode = (code: string) => [...code].join(' ');
