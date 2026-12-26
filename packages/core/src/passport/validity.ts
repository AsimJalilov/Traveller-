import { addDays } from '../travel/money';
import { daysBetween, localDay } from '../trips/reminders';

/**
 * Passport validity ("Pasport müddəti"). Pure date logic on calendar days (YYYY-MM-DD); "today"
 * is the Asia/Baku day (as trip reminders). Countries without an admin-verified rule never get
 * "ok": only the fact "the passport expires before the trip ends" is checked for them.
 */

/** Reminder steps: months before expiry. */
export const PASSPORT_EXPIRY_STEPS = [9, 6, 3] as const;
export type PassportReminderStep = '9' | '6' | '3';
/** Margin (days) at or below which a met rule is shown as "tight". */
export const PASSPORT_TIGHT_DAYS = 30;
/** A country whose latest day is within this many days is listed as "soon". */
export const PASSPORT_SOON_DAYS = 90;
/** `verifiedBy` of seeded drafts: never shown to users until an admin verifies the rule. */
export const PASSPORT_RULE_DRAFT = 'seed-draft';
export const PASSPORT_MAX_YEARS_AHEAD = 15;
export const PASSPORT_MIN_DAY = '2000-01-01';
export const PASSPORT_RULE_MAX_MONTHS = 12;

export type PassportValidityBasis = 'arrival' | 'departure';

export interface PassportRuleLike {
  destinationCode: string;
  basis: PassportValidityBasis;
  /** 0–12; departure + 0 = valid for the whole stay. */
  extraMonths: number;
  blankPages?: number | null;
  idCardAccepted?: boolean;
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** A real calendar day in YYYY-MM-DD form (2027-02-30 is not). */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DAY_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
}

/** Adds `n` months (may be negative); the day is clamped to the month's end (Aug 31 + 6 → Feb 28/29). */
export function addMonthsClamped(day: string, n: number): string {
  const m = DAY_RE.exec(day);
  if (!m) throw new Error(`Invalid day: ${day}`);
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + n;
  const y = Math.floor(total / 12);
  const mo = (total % 12) + 1;
  const d = Math.min(Number(m[3]), daysInMonth(y, mo));
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Today's calendar day for passport checks (Asia/Baku). */
export const passportToday = (now: Date = new Date()) => localDay(now);

/** Latest accepted expiry: today + 15 years. */
export const passportMaxDay = (today: string) =>
  addMonthsClamped(today, PASSPORT_MAX_YEARS_AHEAD * 12);

/**
 * Parses the expiry field: "" / null → null (cleared), a real day from 2000-01-01 to today +
 * 15 years → the day. Past days are allowed (status "expired").
 */
export function parsePassportExpiry(
  raw: unknown,
  today: string = passportToday(),
): { ok: true; value: string | null } | { ok: false } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false };
  const v = raw.trim();
  if (v === '') return { ok: true, value: null };
  if (!isCalendarDay(v) || v < PASSPORT_MIN_DAY || v > passportMaxDay(today)) return { ok: false };
  return { ok: true, value: v };
}

/** Last day the passport must be valid for a trip: basis day + extra months (clamped). */
export function requiredUntil(
  rule: Pick<PassportRuleLike, 'basis' | 'extraMonths'>,
  trip: { arrival: string; departure: string },
): string {
  return addMonthsClamped(
    rule.basis === 'arrival' ? trip.arrival : trip.departure,
    rule.extraMonths,
  );
}

export type TripPassportStatus =
  'no_expiry' | 'expired' | 'ends_during_trip' | 'no_rule' | 'fails' | 'tight' | 'ok';

export interface TripPassportCheck {
  status: TripPassportStatus;
  requiredUntil?: string;
  /** Days between the required day and the expiry (≥ 0 for tight / ok). */
  marginDays?: number;
  /** The rule also accepts a national ID card (shown with fails / ends_during_trip / expired). */
  idCardOk?: boolean;
}

/** Checks one trip (arrival `start`, departure `end`). Priority as in the spec. */
export function checkTrip(i: {
  expiresOn: string | null;
  rule: PassportRuleLike | null;
  start: string;
  end: string;
  today: string;
}): TripPassportCheck {
  const { expiresOn, rule } = i;
  if (!expiresOn) return { status: 'no_expiry' };
  const idCard = rule?.idCardAccepted ? { idCardOk: true } : {};
  if (expiresOn < i.today) return { status: 'expired', ...idCard };
  if (expiresOn < i.end) return { status: 'ends_during_trip', ...idCard };
  if (!rule) return { status: 'no_rule' };
  const required = requiredUntil(rule, { arrival: i.start, departure: i.end });
  if (expiresOn < required) return { status: 'fails', requiredUntil: required, ...idCard };
  const marginDays = daysBetween(required, expiresOn);
  return {
    status: marginDays <= PASSPORT_TIGHT_DAYS ? 'tight' : 'ok',
    requiredUntil: required,
    marginDays,
  };
}

/**
 * The latest arrival (arrival basis) or departure (departure basis) day the rule still allows:
 * the largest day d with d + extraMonths ≤ expiry (consistent with `requiredUntil` clamping).
 */
export function latestAllowedDay(expiresOn: string, extraMonths: number): string {
  let day = addMonthsClamped(expiresOn, -extraMonths);
  // Clamping can make later days map onto the same month end (Aug 31 + 6 = Feb 28).
  for (let i = 0; i < 4; i++) {
    const next = addDays(day, 1);
    if (addMonthsClamped(next, extraMonths) > expiresOn) break;
    day = next;
  }
  return day;
}

export type CountryPassportStatus = 'no_expiry' | 'expired' | 'no_rule' | 'blocked' | 'soon' | 'ok';

export interface CountryPassportCheck {
  status: CountryPassportStatus;
  /** Latest arrival (arrival basis) or departure (departure basis) day. */
  latestDay?: string;
  idCardOk?: boolean;
}

/** A country in general: no stay length is assumed. */
export function checkCountry(i: {
  expiresOn: string | null;
  rule: PassportRuleLike | null;
  today: string;
}): CountryPassportCheck {
  if (!i.expiresOn) return { status: 'no_expiry' };
  const idCard = i.rule?.idCardAccepted ? { idCardOk: true } : {};
  if (i.expiresOn < i.today) return { status: 'expired', ...idCard };
  if (!i.rule) return { status: 'no_rule' };
  const latestDay = latestAllowedDay(i.expiresOn, i.rule.extraMonths);
  if (latestDay < i.today) return { status: 'blocked', latestDay, ...idCard };
  return {
    status: daysBetween(i.today, latestDay) <= PASSPORT_SOON_DAYS ? 'soon' : 'ok',
    latestDay,
  };
}

/** Whole months from `today` to `expiresOn` (0 when less than a month or expired). */
export function monthsLeft(today: string, expiresOn: string): number {
  if (expiresOn <= today) return 0;
  let n = 0;
  while (n < 240 && addMonthsClamped(today, n + 1) <= expiresOn) n++;
  return n;
}

export interface PassportOverview<R extends PassportRuleLike> {
  status: 'no_expiry' | 'expired' | 'blocked' | 'ok';
  blocked: { rule: R; latestDay: string }[];
  soon: { rule: R; latestDay: string }[];
  monthsLeft: number;
}

/** Pasportum page: verified rules split into blocked and soon (latest day first). */
export function passportOverview<R extends PassportRuleLike>(
  expiresOn: string | null,
  rules: readonly R[],
  today: string,
): PassportOverview<R> {
  if (!expiresOn) return { status: 'no_expiry', blocked: [], soon: [], monthsLeft: 0 };
  if (expiresOn < today) return { status: 'expired', blocked: [], soon: [], monthsLeft: 0 };
  const blocked: PassportOverview<R>['blocked'] = [];
  const soon: PassportOverview<R>['soon'] = [];
  for (const rule of rules) {
    const c = checkCountry({ expiresOn, rule, today });
    if (!c.latestDay) continue;
    if (c.status === 'blocked') blocked.push({ rule, latestDay: c.latestDay });
    else if (c.status === 'soon') soon.push({ rule, latestDay: c.latestDay });
  }
  const byDay = (a: { latestDay: string }, b: { latestDay: string }) =>
    a.latestDay.localeCompare(b.latestDay);
  return {
    status: blocked.length ? 'blocked' : 'ok',
    blocked: blocked.sort(byDay),
    soon: soon.sort(byDay),
    monthsLeft: monthsLeft(today, expiresOn),
  };
}

/** Day a reminder step is due: expiry − n months (clamped). */
export const passportStepDay = (expiresOn: string, months: number) =>
  addMonthsClamped(expiresOn, -months);

/**
 * The expiry reminder due today, if any. Only the latest step whose day has come is sent (a
 * missed earlier step is not sent late once the next step's day has come); steps that had
 * passed when the date was entered (`stepDay ≤ setDay`) are skipped; nothing on or after expiry.
 */
export function duePassportReminder(i: {
  expiresOn: string;
  setDay: string;
  today: string;
  sent: ReadonlySet<string>;
}): PassportReminderStep | null {
  if (i.today >= i.expiresOn) return null;
  let latest: number | null = null;
  for (const n of PASSPORT_EXPIRY_STEPS) {
    if (passportStepDay(i.expiresOn, n) <= i.today) latest = n;
  }
  if (latest === null) return null;
  const step = String(latest) as PassportReminderStep;
  if (passportStepDay(i.expiresOn, latest) <= i.setDay) return null;
  if (i.sent.has(step)) return null;
  return step;
}

/** Steps before `step` (they are marked sent together with it, never sent late). */
export const earlierPassportSteps = (step: PassportReminderStep): PassportReminderStep[] =>
  PASSPORT_EXPIRY_STEPS.filter((n) => n > Number(step)).map(
    (n) => String(n) as PassportReminderStep,
  );
