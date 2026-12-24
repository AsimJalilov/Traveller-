import type { Cents } from '../travel/money';

export const DEFAULT_ALERT_CHECK_HOURS = 6;
export const DEFAULT_NOTIFY_COOLDOWN_HOURS = 12;
export const DROP_PERCENT_OPTIONS = [5, 10, 15, 20, 30] as const;

export interface AlertState {
  maxPriceCents: Cents;
  /** Change threshold in percent (drops, and rises when notifyRise is on). */
  dropPercent: number | null;
  /** Also tell the user when the price goes up by dropPercent or more. */
  notifyRise?: boolean;
  lastNotifiedAt: Date | null;
  lastNotifiedPriceCents: Cents | null;
}

export type NotifyReason = 'target' | 'drop' | 'rise';

export interface AlertDecision {
  notify: boolean;
  reason: NotifyReason | null;
  /** Price the change was measured against (for the message), if any. */
  referenceCents: Cents | null;
}

/** Signed change vs the reference: positive = price went up. */
export function priceChange(priceCents: Cents, referenceCents: Cents | null) {
  if (referenceCents === null || referenceCents <= 0) return null;
  const amountCents = priceCents - referenceCents;
  return { amountCents, percent: Math.round((amountCents / referenceCents) * 100) };
}

/**
 * Should this price trigger a notification?
 * - target: price is at/below the user's max price (and lower than the last notified price);
 * - drop: price fell >= dropPercent vs the reference;
 * - rise: price rose >= dropPercent vs the reference (only when notifyRise is on).
 * The reference is the last notified price, else the first price we saw for the alert,
 * so each message describes the move since the user last heard from us. A cooldown keeps
 * a jumpy price from spamming the user every check.
 */
export function evaluateAlert(
  alert: AlertState,
  priceCents: Cents | null,
  baselineCents: Cents | null,
  now: Date,
  cooldownHours = DEFAULT_NOTIFY_COOLDOWN_HOURS,
): AlertDecision {
  const none: AlertDecision = { notify: false, reason: null, referenceCents: null };
  if (priceCents === null) return none;
  if (
    alert.lastNotifiedAt &&
    now.getTime() - alert.lastNotifiedAt.getTime() < cooldownHours * 3_600_000
  )
    return none;

  const reference = alert.lastNotifiedPriceCents ?? baselineCents;
  const change = priceChange(priceCents, reference);
  const threshold = alert.dropPercent ?? 0;

  if (
    alert.notifyRise &&
    threshold > 0 &&
    change &&
    change.amountCents > 0 &&
    (change.amountCents / (reference ?? 1)) * 100 >= threshold
  )
    return { notify: true, reason: 'rise', referenceCents: reference };

  // Below this point only lower prices count.
  if (alert.lastNotifiedPriceCents !== null && priceCents >= alert.lastNotifiedPriceCents)
    return none;

  if (priceCents <= alert.maxPriceCents)
    return {
      notify: true,
      reason: 'target',
      referenceCents: change && change.amountCents < 0 ? reference : null,
    };

  if (threshold > 0 && change && reference) {
    const dropped = (-change.amountCents / reference) * 100;
    if (dropped >= threshold) return { notify: true, reason: 'drop', referenceCents: reference };
  }
  return none;
}

/** Departure window still open (at least one departure date today or later). */
export function alertWindow(departFrom: string, departTo: string, today: string) {
  const start = departFrom > today ? departFrom : today;
  if (start > departTo) return null;
  const flexDays = Math.round(
    (Date.parse(`${departTo}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000,
  );
  return { start, flexDays };
}

export function parseHours(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
