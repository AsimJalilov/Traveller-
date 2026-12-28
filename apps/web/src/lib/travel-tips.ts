import 'server-only';
import {
  REQUEST_LIMITS,
  SEARCH_MAX_CHARS,
  checkTravelTip,
  countryCityNames,
  effectiveSort,
  excerpt,
  highlightRanges,
  isOldVisit,
  isTravelTipCategory,
  isTravelTipLanguage,
  localDay,
  readingMinutes,
  searchTerms,
  type TipFieldError,
  type TravelTipCategory,
  type TravelTipLanguage,
  type TravelTipSort,
  type VisaType,
} from '@travelapp/core';
import { createTopicModerator, type TopicModerationProvider } from '@travelapp/core/travel-tips';
import { TravelTipError, getPrisma, travelTipRepo, type PublicTip } from '@travelapp/db';
import { LOCALES, regionName, tipVisitLabel, type Locale } from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { counterStore, withinLimit } from '@/lib/rate-limit';
import { getVisaRule } from '@/lib/visa';

export { travelTipsEnabled } from '@/lib/travel-tips-flag';

/** A country tips page is indexed (and in the sitemap) from this many published tips. */
export const TIPS_INDEX_MIN = 3;

// ---------- List parameters ----------

export interface TipParams {
  country: string | null;
  city: string | null;
  category: TravelTipCategory | null;
  lang: TravelTipLanguage | null;
  q: string | null;
  sort: TravelTipSort;
  /** The `?sort=` as given (empty = default). */
  sortParam: string | null;
  terms: string[];
  /** `?q=` over 100 characters. */
  queryTooLong: boolean;
}

const one = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? undefined;

export function parseTipParams(
  sp: Record<string, string | string[] | undefined>,
  fixedCountry?: string | null,
): TipParams {
  const country = fixedCountry ?? one(sp.country)?.trim().toUpperCase();
  const city = one(sp.city)?.trim().toLowerCase();
  const category = one(sp.category);
  const lang = one(sp.lang);
  const rawQ = one(sp.q)?.trim() ?? '';
  const queryTooLong = rawQ.length > SEARCH_MAX_CHARS;
  const q = rawQ.slice(0, SEARCH_MAX_CHARS) || null;
  const terms = searchTerms(q);
  const sortParam = one(sp.sort) ?? null;
  return {
    country: country && /^[A-Z]{2}$/.test(country) ? country : null,
    city: city && /^[\p{L}\p{N}]{1,60}$/u.test(city) ? city : null,
    category: isTravelTipCategory(category) ? category : null,
    lang: isTravelTipLanguage(lang) ? lang : null,
    q,
    sort: effectiveSort(sortParam, terms.length > 0),
    sortParam:
      sortParam && effectiveSort(sortParam, terms.length > 0) === sortParam ? sortParam : null,
    terms,
    queryTooLong,
  };
}

export { tipsHref } from '@/lib/travel-tips-href';

export const hasFilters = (p: TipParams, withCountry = false) =>
  !!(p.q || p.category || p.city || p.lang || (withCountry && p.country));

// ---------- Card view (plain JSON for client components and the API) ----------

export interface TipVisa {
  type: VisaType;
  maxStayDays: number | null;
}

export interface TipCard {
  id: string;
  countryCode: string;
  countrySlug: string;
  category: TravelTipCategory;
  language: TravelTipLanguage;
  title: string;
  titleRanges: [number, number][];
  city: string | null;
  cityKey: string | null;
  cityRanges: [number, number][];
  /** "mart 2026". */
  visitLabel: string;
  visitedMonth: string;
  readingMinutes: number;
  old: boolean;
  excerpt: string;
  excerptRanges: [number, number][];
  mentionsVisa: boolean;
  visa: TipVisa | null;
  author: { displayName: string; phoneVerified: boolean; tipCount: number; helpfulTotal: number };
  helpfulCount: number;
  edited: boolean;
  status: 'published' | 'hidden';
  isOwner: boolean;
  viewerVoted: boolean;
  viewerReported: boolean;
}

/** The viewer's official rule for each country of visa / border tips. */
export async function visaFor(passport: string, tips: readonly PublicTip[]) {
  const codes = [...new Set(tips.filter((t) => t.mentionsVisa).map((t) => t.countryCode))];
  const rules = await Promise.all(codes.map((c) => getVisaRule(passport, c)));
  return new Map(
    codes.map((c, i) => {
      const r = rules[i];
      return [c, r ? { type: r.type, maxStayDays: r.maxStayDays ?? null } : null] as const;
    }),
  );
}

export function toTipCard(
  t: PublicTip,
  locale: Locale,
  opts: {
    terms?: readonly string[];
    visa?: Map<string, TipVisa | null>;
    words?: number;
    now?: Date;
  } = {},
): TipCard {
  const terms = opts.terms ?? [];
  const ex = excerpt(t.body, terms, opts.words);
  return {
    id: t.id,
    countryCode: t.countryCode,
    countrySlug: t.countrySlug,
    category: t.category,
    language: t.language,
    title: t.title,
    titleRanges: highlightRanges(t.title, terms),
    city: t.city,
    cityKey: t.cityKey,
    cityRanges: t.city ? highlightRanges(t.city, terms) : [],
    visitLabel: tipVisitLabel(locale, t.visitedMonth),
    visitedMonth: t.visitedMonth,
    readingMinutes: readingMinutes(t.wordCount),
    old: isOldVisit(t.visitedMonth, opts.now),
    excerpt: ex.text,
    excerptRanges: ex.ranges,
    mentionsVisa: t.mentionsVisa,
    visa: t.mentionsVisa ? (opts.visa?.get(t.countryCode) ?? null) : null,
    author: t.author,
    helpfulCount: t.helpfulCount,
    edited: !!t.editedAt,
    status: t.status,
    isOwner: t.isOwner,
    viewerVoted: t.viewerVoted,
    viewerReported: t.viewerReported,
  };
}

// ---------- Topic check and submit ----------

let moderator: TopicModerationProvider | null = null;
export function getTopicModerator(): TopicModerationProvider {
  moderator ??= createTopicModerator(process.env, {
    counter: counterStore(),
    today: () => localDay(new Date()),
    onError: (e) =>
      console.error('[tips] topic check fell back', e instanceof Error ? e.message : e),
  });
  return moderator;
}

/** Country names in all UI languages and its airport cities (keyword topic signal only). */
export function placeNames(countryCode: string, city: string | null): string[] {
  const names = LOCALES.map((l) => regionName(l, countryCode));
  for (const c of countryCityNames(countryCode)) names.push(c.az, c.en, c.ru, c.tr);
  if (city) names.push(city);
  return [...new Set(names)];
}

export type SubmitResult =
  | { ok: true; id: string; topicCheckedBy: 'claude' | 'keywords' }
  | {
      ok: false;
      status: number;
      error: string;
      errors?: TipFieldError[];
    };

const fail = (status: number, error: string, errors?: TipFieldError[]): SubmitResult => ({
  ok: false,
  status,
  error,
  ...(errors ? { errors } : {}),
});

const GATE_STATUS: Record<string, number> = {
  suspended: 403,
  phone_required: 403,
  name_required: 403,
  terms_required: 403,
  published_limit: 409,
  tip_hidden: 403,
  not_found: 404,
  own_tip: 403,
  already_reported: 409,
  unauthorized: 401,
};

export function tipErrorStatus(code: string) {
  return GATE_STATUS[code] ?? 400;
}

/**
 * One submit (web form or API): gates, the hourly check limit (every submit counts), validation,
 * text guards and the topic check, then the daily publish limit and the save. A refused tip is
 * never stored (and its text is not logged).
 */
export async function submitTip(
  user: AppUser,
  raw: Record<string, unknown>,
  opts: { editId?: string; acceptTerms?: boolean } = {},
): Promise<SubmitResult> {
  const db = getPrisma();
  const status = await travelTipRepo.authorStatus(db, user.id);
  const gate = travelTipRepo.postingGate(status, {
    acceptTerms: opts.acceptTerms,
    edit: !!opts.editId,
  });
  if (gate) return fail(tipErrorStatus(gate), gate);

  let fixed: Record<string, unknown> = {};
  if (opts.editId) {
    try {
      const t = await travelTipRepo.editableTip(db, opts.editId, user.id);
      // Country and language stay as published.
      fixed = { countryCode: t.countryCode, language: t.language };
    } catch (e) {
      if (e instanceof TravelTipError) return fail(tipErrorStatus(e.code), e.code);
      throw e;
    }
  }
  if (!(await withinLimit(REQUEST_LIMITS.travelTipCheck, `user:${user.id}`)))
    return fail(429, 'rate_limited');
  if (opts.editId && !(await withinLimit(REQUEST_LIMITS.travelTipEdit, `user:${user.id}`)))
    return fail(429, 'rate_limited');

  const input = { ...raw, ...fixed };
  const countryCode = String(input.countryCode ?? input.country ?? '').toUpperCase();
  const country = /^[A-Z]{2}$/.test(countryCode)
    ? await db.country.findUnique({ where: { code: countryCode }, select: { code: true } })
    : null;
  if (!country) input.countryCode = '';
  const r = await checkTravelTip(
    input,
    {
      moderator: getTopicModerator(),
      countryName: country ? regionName('en', country.code) : '',
      placeNames: country ? placeNames(country.code, String(input.city ?? '') || null) : [],
    },
    { edit: !!opts.editId },
  );
  if (!r.ok) return fail(422, 'tip_refused', r.errors);

  try {
    if (opts.editId) {
      await travelTipRepo.editTip(db, opts.editId, user.id, r.value, {
        topicCheckedBy: r.topicCheckedBy,
      });
      return { ok: true, id: opts.editId, topicCheckedBy: r.topicCheckedBy };
    }
    if (!(await withinLimit(REQUEST_LIMITS.travelTipCreate, `user:${user.id}`)))
      return fail(429, 'rate_limited');
    const created = await travelTipRepo.createTip(db, user.id, r.value, {
      topicCheckedBy: r.topicCheckedBy,
      acceptTerms: opts.acceptTerms,
    });
    return { ok: true, id: created.id, topicCheckedBy: r.topicCheckedBy };
  } catch (e) {
    if (e instanceof TravelTipError) return fail(tipErrorStatus(e.code), e.code);
    throw e;
  }
}

/** `?next=` after phone verification: only the tip form of this locale. */
export function tipsNextPath(locale: string, raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const re = new RegExp(`^/${locale}/tips/new(?:\\?country=[A-Z]{2})?$`);
  return re.test(raw) ? raw : null;
}
