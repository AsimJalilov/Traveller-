import { priceTrend } from './trend';

/**
 * "When to buy" (Bilet alma vaxtı): plain, explainable rules over our own stored price checks.
 * No ML and no external forecast: one state plus one to three reasons (codes + numbers, localized
 * by the UI), always shown as an estimate.
 */

/** The same window everywhere (cards, detail, API, worker): last 30 checks within 30 days. */
export const ADVICE_WINDOW = { checks: 30, days: 30 } as const;
/** Minimum history before any advice: 5 prices spread over at least 48 hours. */
export const ADVICE_MIN_CHECKS = 5;
export const ADVICE_MIN_SPAN_HOURS = 48;
/** ±10 % vs the usual price. */
export const ADVICE_BELOW_PERCENT = -10;
export const ADVICE_ABOVE_PERCENT = 10;
/** "Near departure": 14 days or less; the price may be up to 5 % above usual. */
export const ADVICE_NEAR_DAYS = 14;
export const ADVICE_NEAR_MAX_PERCENT = 5;
/** "Wait" only with more than 21 days to go; the route rule applies within 21 days. */
export const ADVICE_WAIT_MIN_DAYS = 21;
export const ADVICE_ROUTE_MAX_PERCENT = 10;
/** Recent direction: median of the last 3 vs the 3 before; smaller moves are "flat". */
export const ADVICE_FLAT_PERCENT = 3;

/** Route rule: late (≤ 14 days before departure) vs early (30–90 days) prices on one route. */
export const ROUTE_RULE = {
  lookbackDays: 365,
  lateMaxDays: 14,
  earlyMinDays: 30,
  earlyMaxDays: 90,
  minChecks: 20,
  minDepartDates: 5,
  minRisePercent: 10,
  cacheSeconds: 24 * 3600,
} as const;

export type BuyAdviceState = 'buy' | 'wait' | 'normal' | 'unknown';
export const BUY_ADVICE_STATES = ['buy', 'wait', 'normal', 'unknown'] as const;

export type BuyAdviceReason =
  | { code: 'belowUsual'; params: { pct: number } }
  | { code: 'aboveUsual'; params: { pct: number } }
  | { code: 'nearUsual'; params: { pct: number; dir: 'below' | 'above' | 'same' } }
  | { code: 'lowestSeen'; params: { n: number } }
  | { code: 'nearDeparture'; params: { days: number } }
  | { code: 'routeRises'; params: { percent: number } }
  | { code: 'falling'; params: Record<string, never> }
  | { code: 'rising'; params: Record<string, never> }
  | { code: 'daysLeft'; params: { days: number } }
  | { code: 'fewChecks'; params: { n: number; days: number } }
  | { code: 'noPrices'; params: Record<string, never> };

export type BuyAdviceReasonCode = BuyAdviceReason['code'];

export interface BuyAdvice {
  state: BuyAdviceState;
  /** 1–3; the deciding reason first. */
  reasons: BuyAdviceReason[];
  /** Prices the advice is based on. */
  points: number;
  /** Time of the latest check in the window (footnote "son yoxlama …"). */
  lastCheckedAt: Date | null;
  /** Latest vs usual (median of earlier checks), whole percent; null when unknown. */
  percentVsUsual: number | null;
  daysToDeparture: number;
}

export interface RouteLateRise {
  percent: number;
}

/** One stored check (a PriceSnapshot). */
export interface AdviceSnapshot {
  priceCents: number | null;
  currency: string;
  capturedAt: Date;
  departDate: Date | string | null;
}

export interface AdviceCheck {
  priceCents: number | null;
  capturedAt: Date;
  /** Cheapest option's departure, YYYY-MM-DD. */
  departDate: string | null;
}

const DAY_MS = 86_400_000;
const isoOf = (d: Date | string | null): string | null =>
  d === null ? null : typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
const dayDiff = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const at = (i: number) => s[i] ?? 0;
  return s.length % 2 ? at(mid) : Math.round((at(mid - 1) + at(mid)) / 2);
}

/**
 * The advice window: checks in the alert's own currency, captured within the last 30 days, the
 * newest 30 of them, oldest first. Input in any order.
 */
export function adviceWindow(
  snapshots: readonly AdviceSnapshot[],
  currency: string,
  now: Date,
): AdviceCheck[] {
  const since = now.getTime() - ADVICE_WINDOW.days * DAY_MS;
  // The newest 30 checks first, then the currency filter: the same rows whether the caller
  // loaded 30 (cards, worker) or 120 (detail page) snapshots.
  return snapshots
    .filter((s) => s.capturedAt.getTime() >= since)
    .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime())
    .slice(-ADVICE_WINDOW.checks)
    .filter((s) => s.currency === currency)
    .map((s) => ({
      priceCents: s.priceCents,
      capturedAt: s.capturedAt,
      departDate: isoOf(s.departDate),
    }));
}

/**
 * Departure the advice counts down to: the cheapest option of the latest priced check, else the
 * start of the alert's window (today when the window is already open).
 */
export function adviceDepartDate(
  checks: readonly AdviceCheck[],
  departFrom: string,
  departTo: string,
  today: string,
): string {
  const latest = [...checks].reverse().find((c) => c.priceCents !== null && c.departDate);
  const open = departTo >= today;
  // A cheapest day that has already passed while the window is still open (an older check):
  // count to the window's first day still ahead instead of hiding the advice.
  if (latest?.departDate && (latest.departDate >= today || !open)) return latest.departDate;
  if (departFrom < today && open) return today;
  return departFrom;
}

function recentDirection(prices: readonly number[]): 'falling' | 'rising' | 'flat' | null {
  if (prices.length < 6) return null;
  const last = median(prices.slice(-3));
  const before = median(prices.slice(-6, -3));
  if (before <= 0) return null;
  const pct = Math.round(((last - before) / before) * 100);
  if (Math.abs(pct) < ADVICE_FLAT_PERCENT) return 'flat';
  return pct < 0 ? 'falling' : 'rising';
}

export interface BuyAdviceInput {
  /** The advice window (see `adviceWindow`), oldest first; null = no price at that check. */
  checks: readonly AdviceCheck[];
  /** YYYY-MM-DD (see `adviceDepartDate`). */
  departDate: string;
  /** YYYY-MM-DD, Asia/Baku. */
  today: string;
  routeLateRise: RouteLateRise | null;
  /** How often the watch is checked, for the "look again in N days" hint (default 6 h). */
  checkHours?: number;
}

/** The rules, first match wins. Null when the departure has passed (nothing is shown). */
export function buyAdvice(input: BuyAdviceInput): BuyAdvice | null {
  const days = dayDiff(input.today, input.departDate);
  if (days < 0) return null;
  const priced = input.checks.filter(
    (c): c is AdviceCheck & { priceCents: number } => c.priceCents !== null && c.priceCents > 0,
  );
  const prices = priced.map((c) => c.priceCents);
  const lastCheckedAt = input.checks.at(-1)?.capturedAt ?? null;
  const base = { points: prices.length, lastCheckedAt, daysToDeparture: days };

  // 2. Too little history.
  if (prices.length === 0)
    return { ...base, state: 'unknown', percentVsUsual: null, reasons: [reason('noPrices')] };
  const first = priced[0]?.capturedAt.getTime() ?? 0;
  const last = priced.at(-1)?.capturedAt.getTime() ?? 0;
  const spanHours = (last - first) / 3_600_000;
  if (prices.length < ADVICE_MIN_CHECKS || spanHours < ADVICE_MIN_SPAN_HOURS) {
    const checkHours = input.checkHours && input.checkHours > 0 ? input.checkHours : 6;
    const byCount = Math.max(0, ADVICE_MIN_CHECKS - prices.length) * checkHours;
    const bySpan = Math.max(0, ADVICE_MIN_SPAN_HOURS - spanHours);
    const wait = Math.max(1, Math.ceil(Math.max(byCount, bySpan) / 24));
    // No "look again in N days" when the departure comes first (days 0 = no hint).
    return {
      ...base,
      state: 'unknown',
      percentVsUsual: null,
      reasons: [{ code: 'fewChecks', params: { n: prices.length, days: wait > days ? 0 : wait } }],
    };
  }

  // 3. Latest vs usual, and the recent direction.
  const pct = priceTrend(prices)?.percent ?? 0;
  const recent = recentDirection(prices);
  const latest = prices.at(-1) ?? 0;
  const lowest = latest < Math.min(...prices.slice(0, -1));
  const route = input.routeLateRise;
  const daysLeft: BuyAdviceReason = { code: 'daysLeft', params: { days } };
  const routeReason: BuyAdviceReason | null = route
    ? { code: 'routeRises', params: { percent: route.percent } }
    : null;
  const recentReason: BuyAdviceReason | null =
    recent === 'falling' ? reason('falling') : recent === 'rising' ? reason('rising') : null;
  const done = (
    state: BuyAdviceState,
    main: BuyAdviceReason,
    extra: (BuyAdviceReason | null)[],
  ) => {
    const reasons: BuyAdviceReason[] = [main];
    for (const r of extra) {
      if (reasons.length >= 3) break;
      if (r && !reasons.some((x) => x.code === r.code)) reasons.push(r);
    }
    return { ...base, state, percentVsUsual: pct, reasons };
  };

  // 4. Buy.
  if (pct <= ADVICE_BELOW_PERCENT)
    return done('buy', { code: 'belowUsual', params: { pct: Math.abs(pct) } }, [
      recentReason,
      daysLeft,
      routeReason,
    ]);
  if (lowest && pct <= 0)
    return done('buy', { code: 'lowestSeen', params: { n: prices.length } }, [
      recentReason,
      daysLeft,
      routeReason,
    ]);
  if (days <= ADVICE_NEAR_DAYS && pct <= ADVICE_NEAR_MAX_PERCENT)
    return done('buy', { code: 'nearDeparture', params: { days } }, [recentReason, routeReason]);
  if (routeReason && days <= ADVICE_WAIT_MIN_DAYS && pct <= ADVICE_ROUTE_MAX_PERCENT)
    return done('buy', routeReason, [recentReason, daysLeft]);

  // 5. Wait.
  if (days > ADVICE_WAIT_MIN_DAYS) {
    if (pct >= ADVICE_ABOVE_PERCENT)
      return done('wait', { code: 'aboveUsual', params: { pct } }, [daysLeft, recentReason]);
    if (recent === 'falling') return done('wait', reason('falling'), [daysLeft]);
  }

  // 6. Usual price.
  const dir = pct === 0 ? 'same' : pct < 0 ? 'below' : 'above';
  return done('normal', { code: 'nearUsual', params: { pct: Math.abs(pct), dir } }, [
    recent === 'rising' ? recentReason : null,
    daysLeft,
    routeReason,
  ]);
}

function reason(code: 'falling' | 'rising' | 'noPrices'): BuyAdviceReason {
  return { code, params: {} };
}

/** Everything a caller needs in one step, so every screen shows the same advice. */
export function adviceForAlert(input: {
  snapshots: readonly AdviceSnapshot[];
  currency: string;
  departFrom: string;
  departTo: string;
  now: Date;
  today: string;
  routeLateRise: RouteLateRise | null;
  checkHours?: number;
}): BuyAdvice | null {
  const checks = adviceWindow(input.snapshots, input.currency, input.now);
  return buyAdvice({
    checks,
    departDate: adviceDepartDate(checks, input.departFrom, input.departTo, input.today),
    today: input.today,
    routeLateRise: input.routeLateRise,
    checkHours: input.checkHours,
  });
}

/** One check on a route (any user, any nights): prices only, never who watches it. */
export interface RouteSnapshot {
  priceCents: number;
  capturedAt: Date;
  departDate: Date | string;
}

/**
 * "Prices on this route usually rise near departure": supported only when both buckets (≤ 14 days
 * before departure; 30–90 days) have ≥ 20 checks from ≥ 5 departure dates and the late median is
 * ≥ 10 % above the early one. Otherwise null, and no claim is made.
 */
export function routeLateRise(snapshots: readonly RouteSnapshot[]): RouteLateRise | null {
  const late: number[] = [];
  const early: number[] = [];
  const lateDates = new Set<string>();
  const earlyDates = new Set<string>();
  for (const s of snapshots) {
    if (!(s.priceCents > 0)) continue;
    const depart = isoOf(s.departDate);
    if (!depart) continue;
    const lead = dayDiff(s.capturedAt.toISOString().slice(0, 10), depart);
    if (lead >= 0 && lead <= ROUTE_RULE.lateMaxDays) {
      late.push(s.priceCents);
      lateDates.add(depart);
    } else if (lead >= ROUTE_RULE.earlyMinDays && lead <= ROUTE_RULE.earlyMaxDays) {
      early.push(s.priceCents);
      earlyDates.add(depart);
    }
  }
  const enough = (prices: number[], dates: Set<string>) =>
    prices.length >= ROUTE_RULE.minChecks && dates.size >= ROUTE_RULE.minDepartDates;
  if (!enough(late, lateDates) || !enough(early, earlyDates)) return null;
  const lateMedian = median(late);
  const earlyMedian = median(early);
  if (earlyMedian <= 0) return null;
  const percent = Math.round((lateMedian / earlyMedian - 1) * 100);
  return lateMedian >= earlyMedian * (1 + ROUTE_RULE.minRisePercent / 100) ? { percent } : null;
}

/** Redis key of the cached route rule (24 h). */
export const routeRuleCacheKey = (origin: string, destination: string, currency: string) =>
  `buyadv:route:${origin}:${destination}:${currency}`;

/**
 * Should the one-time "buy now" message go out? Only when the advice turns to buy (it was not buy
 * at the previous check), the user turned the switch on, and no buy message was sent yet for this
 * route / date setting. The same on every plan.
 */
export function shouldNotifyBuyAdvice(
  prev: string | null,
  next: BuyAdviceState | null,
  alert: { notifyBuyAdvice: boolean; buyAdviceNotifiedAt: Date | null },
): boolean {
  return (
    next === 'buy' && prev !== 'buy' && alert.notifyBuyAdvice && alert.buyAdviceNotifiedAt === null
  );
}
