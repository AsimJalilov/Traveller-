import type { Cents } from '../travel/money';

export const DEFAULT_ALERT_CHECK_HOURS = 6;
export const DEFAULT_NOTIFY_COOLDOWN_HOURS = 12;
export const DROP_PERCENT_OPTIONS = [5, 10, 15, 20, 30] as const;

export interface AlertState {
  maxPriceCents: Cents;
  dropPercent: number | null;
  lastNotifiedAt: Date | null;
  lastNotifiedPriceCents: Cents | null;
}

export type NotifyReason = 'target' | 'drop';

export interface AlertDecision {
  notify: boolean;
  reason: NotifyReason | null;
  /** Price the drop was measured against (for the message). */
  referenceCents: Cents | null;
}

/**
 * Should this price trigger a notification?
 * - target: price is at/below the user's max price;
 * - drop: price fell >= dropPercent vs the reference (last notified price, else the
 *   first price we saw for the alert).
 * Never re-notify for the same or a higher price than last time, and respect a cooldown,
 * so a price that stays low does not spam the user every check.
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
  if (alert.lastNotifiedPriceCents !== null && priceCents >= alert.lastNotifiedPriceCents)
    return none;
  if (
    alert.lastNotifiedAt &&
    now.getTime() - alert.lastNotifiedAt.getTime() < cooldownHours * 3_600_000
  )
    return none;

  if (priceCents <= alert.maxPriceCents)
    return { notify: true, reason: 'target', referenceCents: null };

  const reference = alert.lastNotifiedPriceCents ?? baselineCents;
  if (alert.dropPercent && reference && reference > 0) {
    const dropped = ((reference - priceCents) / reference) * 100;
    if (dropped >= alert.dropPercent)
      return { notify: true, reason: 'drop', referenceCents: reference };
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
