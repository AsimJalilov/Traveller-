/**
 * Bayram təqvimi: official Azerbaijani holiday rest spans, the cheapest trips for each one and
 * the 8 / 6-week reminders. Dates are always entered by an admin from the official text; nothing
 * here guesses or computes a holiday date (lunar holidays included).
 */
import { z } from 'zod';
import { searchBudgetTrips, type BudgetSearchDeps, type TripOption } from '../travel/budget-search';
import { fareCalendarMonthRange, monthOf } from '../travel/fare-calendar';
import { addDays, nightsBetween } from '../travel/money';
import { daysBetween, localDay, localHour } from '../trips/reminders';
import { isAllowedGuideSource, type GuideSourceHostEntry } from '../visa-guide/sources';
import type { VisaType } from '../visa/types';

export const HOLIDAY_KINDS = [
  'new_year',
  'novruz',
  'ramazan',
  'qurban',
  'independence',
  'victory',
  'other',
] as const;
export type HolidayKind = (typeof HOLIDAY_KINDS)[number];
export const LUNAR_HOLIDAY_KINDS: readonly HolidayKind[] = ['ramazan', 'qurban'];
export const isHolidayKind = (v: unknown): v is HolidayKind =>
  typeof v === 'string' && (HOLIDAY_KINDS as readonly string[]).includes(v);

export const HOLIDAY_COUNTRY = 'AZ';
/** Spans of fewer rest days only show dates (no trip offers). */
export const HOLIDAY_MIN_DEAL_DAYS = 3;
export const HOLIDAY_MAX_SPAN_DAYS = 14;
/** Reminder time (Asia/Baku). */
export const HOLIDAY_REMINDER_HOUR = 10;
/** No "just announced" message closer than this many days to the first rest day. */
export const HOLIDAY_LATE_FLOOR_DAYS = 21;
export const HOLIDAY_STEP_DAYS = { '8': 56, '6': 42 } as const;
/** Trips per visa group kept in the cached search (a group chip shows 3). */
export const HOLIDAY_TRIPS_PER_GROUP = 3;
export const HOLIDAY_TRIPS_ALL = 6;
/** Drafts made by the agent from official pages (never published by it). */
export const HOLIDAY_DRAFT_VERIFIER = 'draft-agent';

/**
 * Generic product buffer for visa-required trips when a rule has no typical processing time:
 * our own cautious setting (VISA_LEAD_DAYS_DEFAULT, default 45), never an official figure and
 * never shown as one.
 */
export const VISA_LEAD_DAYS_DEFAULT = 60;
export function parseVisaLeadDays(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 180 ? n : VISA_LEAD_DAYS_DEFAULT;
}

// ---------------------------------------------------------------------------------------------
// Rest span

export type HolidayDayType = 'holiday' | 'transferred' | 'weekend';
export interface HolidayDay {
  date: string;
  type: HolidayDayType;
}
export interface RestSpan {
  start: string;
  end: string;
  days: HolidayDay[];
}
export interface HolidayDatesInput {
  holidayDates: readonly string[];
  transferredRestDates: readonly string[];
  workingSaturdays: readonly string[];
}

export type HolidaySpanErrorCode = 'span_empty' | 'span_gap' | 'span_too_long';
export class HolidaySpanError extends Error {
  constructor(
    readonly code: HolidaySpanErrorCode,
    /** First working day inside the run (span_gap). */
    readonly date?: string,
  ) {
    super(code);
    this.name = 'HolidaySpanError';
  }
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const isWeekend = (iso: string) => weekday(iso) === 0 || weekday(iso) === 6;
const uniqSorted = (xs: readonly string[]) =>
  [...new Set(xs.filter((x) => ISO_DAY.test(x)))].sort();

/**
 * The rest span: one contiguous run of holiday + transferred days, where Sat/Sun between them
 * count as rest, extended over the Sat/Sun that join it at either end, unless that day is a
 * working Saturday. Throws `span_gap` when a working day breaks the run, `span_too_long` over
 * 14 days and `span_empty` with no dates.
 */
export function restSpan(input: HolidayDatesInput): RestSpan {
  const working = new Set(uniqSorted(input.workingSaturdays));
  const holidays = new Set(uniqSorted(input.holidayDates));
  const transferred = new Set(uniqSorted(input.transferredRestDates));
  const rest = uniqSorted([...holidays, ...transferred]);
  const first = rest[0];
  const last = rest[rest.length - 1];
  if (!first || !last) throw new HolidaySpanError('span_empty');
  const restSet = new Set(rest);
  const isRestWeekend = (d: string) => isWeekend(d) && !working.has(d) && !restSet.has(d);

  for (let d = first; d < last; d = addDays(d, 1)) {
    if (!restSet.has(d) && !isRestWeekend(d)) throw new HolidaySpanError('span_gap', d);
    if (nightsBetween(first, d) >= HOLIDAY_MAX_SPAN_DAYS)
      throw new HolidaySpanError('span_too_long');
  }
  let start = first;
  while (isRestWeekend(addDays(start, -1))) start = addDays(start, -1);
  let end = last;
  while (isRestWeekend(addDays(end, 1))) end = addDays(end, 1);
  const length = nightsBetween(start, end) + 1;
  if (length > HOLIDAY_MAX_SPAN_DAYS) throw new HolidaySpanError('span_too_long');

  const days: HolidayDay[] = [];
  for (let d = start; d <= end; d = addDays(d, 1))
    days.push({
      date: d,
      type: holidays.has(d) ? 'holiday' : transferred.has(d) ? 'transferred' : 'weekend',
    });
  return { start, end, days };
}

/** Same as `restSpan`, or null when the dates do not make one span. */
export function tryRestSpan(input: HolidayDatesInput): RestSpan | null {
  try {
    return restSpan(input);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Validation

export const HOLIDAY_ISSUES = [
  'names_missing',
  'no_source',
  'source_not_allowed',
  'dates_wrong_year',
  'span_empty',
  'span_gap',
  'span_too_long',
  'overlap',
] as const;
export type HolidayIssueCode = (typeof HOLIDAY_ISSUES)[number];
export interface HolidayIssue {
  code: HolidayIssueCode;
  date?: string;
  /** names_missing: the languages without a name. */
  locales?: string[];
}

export interface HolidayPeriodDraft extends HolidayDatesInput {
  id?: string | null;
  countryCode: string;
  year: number;
  names: { az: string; en: string; ru: string; tr: string };
  sourceUrls: readonly string[];
}

export interface PublishedSpan {
  id: string;
  countryCode: string;
  restStart: string;
  restEnd: string;
}

/**
 * Days that may belong to `year`: the year itself plus the last week of December before and
 * the first week of January after (a New Year run starts on 31 December).
 */
export function dateFitsYear(day: string, year: number): boolean {
  if (day.startsWith(`${year}-`)) return true;
  if (day >= `${year - 1}-12-25` && day <= `${year - 1}-12-31`) return true;
  return day >= `${year + 1}-01-01` && day <= `${year + 1}-01-07`;
}

/** Everything that stops a period from being published (empty list = valid). */
export function validateHolidayPeriod(
  p: HolidayPeriodDraft,
  allowlistedHosts: readonly GuideSourceHostEntry[],
  published: readonly PublishedSpan[] = [],
): HolidayIssue[] {
  const issues: HolidayIssue[] = [];
  const missing = (['az', 'en', 'ru', 'tr'] as const).filter((l) => !p.names[l]?.trim());
  if (missing.length) issues.push({ code: 'names_missing', locales: missing });
  const urls = p.sourceUrls.map((u) => u.trim()).filter(Boolean);
  if (urls.length === 0) issues.push({ code: 'no_source' });
  else if (urls.some((u) => !isAllowedGuideSource(u, allowlistedHosts).ok))
    issues.push({ code: 'source_not_allowed' });
  const all = [...p.holidayDates, ...p.transferredRestDates, ...p.workingSaturdays];
  const wrong = all.find((d) => !ISO_DAY.test(d) || !dateFitsYear(d, p.year));
  if (wrong) issues.push({ code: 'dates_wrong_year', date: wrong });
  try {
    const span = restSpan(p);
    const clash = published.find(
      (o) =>
        o.id !== p.id &&
        o.countryCode === p.countryCode &&
        o.restStart <= span.end &&
        o.restEnd >= span.start,
    );
    if (clash) issues.push({ code: 'overlap' });
  } catch (e) {
    if (e instanceof HolidaySpanError)
      issues.push({ code: e.code, ...(e.date ? { date: e.date } : {}) });
    else throw e;
  }
  return issues;
}

/** Admin form input (dates as lists, names per language, source URLs one per line). */
export const holidayPeriodInputSchema = z.object({
  kind: z.enum(HOLIDAY_KINDS),
  year: z.coerce.number().int().min(2024).max(2100),
  lunar: z.boolean(),
  nameAz: z.string().trim().max(120),
  nameEn: z.string().trim().max(120),
  nameRu: z.string().trim().max(120),
  nameTr: z.string().trim().max(120),
  holidayDates: z.array(z.iso.date()).max(14),
  transferredRestDates: z.array(z.iso.date()).max(14),
  workingSaturdays: z.array(z.iso.date()).max(14),
  sourceUrls: z.array(z.string().trim().max(500)).max(5),
  adminNote: z.string().trim().max(1000).optional().default(''),
});
export type HolidayPeriodInput = z.infer<typeof holidayPeriodInputSchema>;

// ---------------------------------------------------------------------------------------------
// Lists

export interface HolidaySpanLike {
  restStart: string;
  restEnd: string;
}

export const spanDays = (p: HolidaySpanLike) => nightsBetween(p.restStart, p.restEnd) + 1;

function addMonthsToDay(day: string, months: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/** Published periods not over yet, starting within `months` (and the rest of the year). */
export function upcomingHolidays<T extends HolidaySpanLike & { status: string }>(
  periods: readonly T[],
  today: string,
  months = 12,
): T[] {
  const until = [addMonthsToDay(today, months), `${today.slice(0, 4)}-12-31`].sort()[1] as string;
  return periods
    .filter((p) => p.status === 'published' && p.restEnd >= today && p.restStart <= until)
    .sort((a, b) => a.restStart.localeCompare(b.restStart));
}

export type HolidayDealStatus = 'ok' | 'short' | 'ongoing' | 'past' | 'beyond';

/** Why a span gets offers or not: ≥ 3 days, starting after today, inside the fare horizon. */
export function holidayDealStatus(p: HolidaySpanLike, today: string): HolidayDealStatus {
  if (p.restEnd < today) return 'past';
  if (p.restStart <= today) return 'ongoing';
  if (spanDays(p) < HOLIDAY_MIN_DEAL_DAYS) return 'short';
  if (monthOf(p.restEnd) > fareCalendarMonthRange(today).last) return 'beyond';
  return 'ok';
}

export const holidayDealEligible = (p: HolidaySpanLike, today: string) =>
  holidayDealStatus(p, today) === 'ok';

/** Days from today to the first rest day (0 when it already started). */
export const daysUntil = (p: HolidaySpanLike, today: string) =>
  Math.max(0, daysBetween(today, p.restStart));

// ---------------------------------------------------------------------------------------------
// Trips

export type HolidayVisaGroup = 'free' | 'easy' | 'required';
export const HOLIDAY_VISA_FILTERS = ['all', 'free', 'easy', 'required'] as const;
export type HolidayVisaFilter = (typeof HOLIDAY_VISA_FILTERS)[number];
export const isHolidayVisaFilter = (v: unknown): v is HolidayVisaFilter =>
  typeof v === 'string' && (HOLIDAY_VISA_FILTERS as readonly string[]).includes(v);

export function visaGroupOf(type: VisaType): HolidayVisaGroup {
  if (type === 'visa_free') return 'free';
  if (type === 'visa_required') return 'required';
  return 'easy';
}

export interface HolidayTripsResult {
  origin: string;
  currency: string;
  restStart: string;
  restEnd: string;
  /** Cheapest per group (up to 2 × 3, so lead-time sorting still has 3 to show). */
  groups: Record<HolidayVisaGroup, TripOption[]>;
  /** Priced trips per group (before the cut). */
  counts: Record<HolidayVisaGroup, number>;
  checked: number;
  failed: string[];
}

/**
 * Cheapest flight + hotel trips for one rest span: depart on the first rest day, return on the
 * last, 1 traveller, every visa type (grouped), stays over the allowed days dropped.
 */
export async function searchHolidayTrips(
  passportCountryCode: string,
  opts: { origin: string; period: HolidaySpanLike; keepPerGroup?: number },
  deps: BudgetSearchDeps,
): Promise<HolidayTripsResult> {
  const keep = opts.keepPerGroup ?? HOLIDAY_TRIPS_ALL;
  const r = await searchBudgetTrips(
    passportCountryCode,
    {
      origin: opts.origin,
      departDate: opts.period.restStart,
      returnDate: opts.period.restEnd,
      flexDays: 0,
      budget: null,
      travelers: 1,
      visaFilter: 'all',
    },
    deps,
  );
  const groups: Record<HolidayVisaGroup, TripOption[]> = { free: [], easy: [], required: [] };
  for (const o of r.options) if (!o.exceedsMaxStay) groups[visaGroupOf(o.visa.type)].push(o);
  const counts = {
    free: groups.free.length,
    easy: groups.easy.length,
    required: groups.required.length,
  };
  return {
    origin: opts.origin,
    currency: r.currency,
    restStart: opts.period.restStart,
    restEnd: opts.period.restEnd,
    groups: {
      free: groups.free.slice(0, keep),
      easy: groups.easy.slice(0, keep),
      required: groups.required.slice(0, keep),
    },
    counts,
    checked: r.checked,
    failed: r.failed,
  };
}

/**
 * Redis key of one cached holiday search (web pages, API and the reminder worker share it):
 * origin, passport, display currency, period id and the span start.
 */
export function holidayTripsCacheKey(k: {
  origin: string;
  passport: string;
  currency: string;
  periodId: string;
  restStart: string;
}): string {
  return `holiday:${k.origin}:${k.passport}:${k.currency}:${k.periodId}:${k.restStart}`;
}

/** True when nothing was priced and providers failed: show the error state, not "empty". */
export function holidayTripsFailed(r: HolidayTripsResult): boolean {
  return r.counts.free + r.counts.easy + r.counts.required === 0 && r.failed.length > 0;
}

export interface VisaLead {
  ok: boolean;
  daysLeft: number;
  basis: 'rule' | 'default';
  /** The rule's typical processing days (basis `rule`), else null. */
  typicalProcessingDays: number | null;
}

/**
 * Lead-time check for visa-required trips: days until the first rest day against the rule's
 * typical processing time, or our generic buffer when the rule has none.
 */
export function visaLeadCheck(
  visaType: VisaType,
  typicalProcessingDays: number | null,
  restStart: string,
  today: string,
  defaultDays = VISA_LEAD_DAYS_DEFAULT,
): VisaLead | null {
  if (visaType !== 'visa_required') return null;
  const daysLeft = Math.max(0, daysBetween(today, restStart));
  const rule = typicalProcessingDays !== null && typicalProcessingDays > 0;
  const needed = rule ? typicalProcessingDays : defaultDays;
  return {
    ok: daysLeft >= needed,
    daysLeft,
    basis: rule ? 'rule' : 'default',
    typicalProcessingDays: rule ? typicalProcessingDays : null,
  };
}

export type HolidayTrip = TripOption & { group: HolidayVisaGroup; lead: VisaLead | null };

/**
 * Cards for one chip: 3 for a group, the 6 cheapest of all groups for `all`. Sorted by total,
 * except that visa-required trips with too little time go after the others.
 */
export function pickHolidayTrips(
  r: Pick<HolidayTripsResult, 'groups' | 'restStart'>,
  visa: HolidayVisaFilter,
  o: { today: string; defaultLeadDays?: number; limit?: number },
): HolidayTrip[] {
  const groups: HolidayVisaGroup[] = visa === 'all' ? ['free', 'easy', 'required'] : [visa];
  const limit = o.limit ?? (visa === 'all' ? HOLIDAY_TRIPS_ALL : HOLIDAY_TRIPS_PER_GROUP);
  return groups
    .flatMap((g) =>
      r.groups[g].map((t): HolidayTrip => ({
        ...t,
        group: g,
        lead: visaLeadCheck(
          t.visa.type,
          t.visa.typicalProcessingDays ?? null,
          r.restStart,
          o.today,
          o.defaultLeadDays,
        ),
      })),
    )
    .sort(
      (a, b) =>
        Number(a.lead?.ok === false) - Number(b.lead?.ok === false) ||
        a.totalCents - b.totalCents ||
        a.destinationCode.localeCompare(b.destinationCode),
    )
    .slice(0, limit);
}

/** Budget-search visa filter for "See more" from a chip. */
export function searchFilterForChip(visa: HolidayVisaFilter): 'visa_free' | 'easy' | 'all' {
  return visa === 'free' ? 'visa_free' : visa === 'easy' ? 'easy' : 'all';
}

// ---------------------------------------------------------------------------------------------
// Reminders

export type HolidayReminderStep = '8' | '6' | 'late' | 'changed';
export interface HolidayReminderLogRow {
  step: string;
  restStart: string;
  sentAt: Date;
}
export interface HolidayReminderPeriod extends HolidaySpanLike {
  publishedAt: Date | null;
  spanChangedAt: Date | null;
}

/** Calendar day in Baku. */
export const holidayToday = (now: Date) => localDay(now);

/**
 * Which message (if any) is due for one user and period now. From 10:00 Asia/Baku:
 * - `changed`: the span moved after a message went out (once);
 * - `6`: from 6 weeks before until 21 days before, if published by the 6-week point;
 * - `8`: from 8 weeks until the 6-week point, if published by the 8-week point;
 * - `late`: published after the 6-week point but ≥ 21 days before, nothing sent yet.
 */
export function dueHolidayReminder(
  period: HolidayReminderPeriod,
  log: readonly HolidayReminderLogRow[],
  now: Date,
): HolidayReminderStep | null {
  if (!period.publishedAt || localHour(now) < HOLIDAY_REMINDER_HOUR) return null;
  const today = holidayToday(now);
  const left = daysBetween(today, period.restStart);
  if (left <= 0) return null;
  const sent = new Set(log.map((l) => l.step));

  if (
    period.spanChangedAt &&
    !sent.has('changed') &&
    log.some((l) => l.sentAt < (period.spanChangedAt as Date) && l.restStart !== period.restStart)
  )
    return 'changed';

  const published = holidayToday(period.publishedAt);
  const point8 = addDays(period.restStart, -HOLIDAY_STEP_DAYS['8']);
  const point6 = addDays(period.restStart, -HOLIDAY_STEP_DAYS['6']);
  const floor = addDays(period.restStart, -HOLIDAY_LATE_FLOOR_DAYS);
  if (today > floor) return null;

  if (today >= point6) {
    if (published <= point6) return sent.has('6') ? null : '6';
    return sent.size === 0 ? 'late' : null;
  }
  if (today >= point8 && published <= point8 && !sent.has('8')) return '8';
  // Published between the 8- and 6-week points: wait for the 6-week message.
  return null;
}
