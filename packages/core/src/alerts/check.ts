import { cached, type Cache } from '../cache/cache';
import type { RateLimiter } from '../cache/rate-limit';
import type {
  Channel,
  DispatchResult,
  NotificationMessage,
  Notifier,
  Recipient,
} from '../notify/notify';
import { dispatchNotification } from '../notify/notify';
import { addDays, type Cents } from '../travel/money';
import type { FlightProvider, FlightQuote } from '../travel/providers';
import {
  DEFAULT_NOTIFY_COOLDOWN_HOURS,
  alertWindow,
  evaluateAlert,
  type AlertDecision,
} from './evaluate';

export interface AlertRecord {
  id: string;
  origin: string;
  destination: string;
  /** YYYY-MM-DD */
  departFrom: string;
  departTo: string;
  nights: number;
  maxPriceCents: Cents;
  currency: string;
  dropPercent: number | null;
  notifyRise?: boolean;
  channels: Channel[];
  lastNotifiedAt: Date | null;
  lastNotifiedPriceCents: Cents | null;
  recipient: Recipient;
}

export interface AlertStore {
  /** First price ever recorded for the alert (drop reference before any notification). */
  baselinePrice(alertId: string): Promise<Cents | null>;
  recordCheck(
    alertId: string,
    quote: FlightQuote | null,
    provider: string,
    at: Date,
  ): Promise<void>;
  recordNotified(alertId: string, priceCents: Cents, at: Date): Promise<void>;
  deactivate(alertId: string): Promise<void>;
}

export interface CheckAlertDeps {
  flights: FlightProvider;
  store: AlertStore;
  notifiers: readonly Notifier[];
  buildMessage: (
    alert: AlertRecord,
    decision: AlertDecision,
    quote: FlightQuote,
  ) => NotificationMessage;
  now?: Date;
  cache?: Cache;
  cacheTtlSeconds?: number;
  limiter?: RateLimiter;
  cooldownHours?: number;
  /** false = only record the price (e.g. first check right after creating the alert). */
  notify?: boolean;
  /**
   * "When to buy": runs after the check is recorded. When its step wants the one-time buy
   * message, it goes out with this check: merged into the price alert message when that one is
   * sent too (one message), else on its own. Both honour the cooldown. A failing step never
   * stops the price alert.
   */
  buyAdvice?: (alert: AlertRecord, now: Date) => Promise<BuyAdviceStep | null>;
}

export interface BuyAdviceStep {
  /** The advice turned to buy and the user wants the one-time message. */
  notify: boolean;
  /** The buy message on its own. */
  message: () => NotificationMessage;
  /** The same as one paragraph added to the price alert message. */
  line: () => string;
  /** Stores the outcome; `sent` = the buy message was delivered with this check. */
  done: (sent: boolean) => Promise<void>;
}

export type CheckAlertResult =
  | { status: 'expired' }
  | {
      status: 'checked';
      priceCents: Cents | null;
      decision: AlertDecision;
      dispatch: DispatchResult | null;
    };

export async function checkAlert(
  alert: AlertRecord,
  deps: CheckAlertDeps,
): Promise<CheckAlertResult> {
  const now = deps.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const window = alertWindow(alert.departFrom, alert.departTo, today);
  if (!window) {
    await deps.store.deactivate(alert.id);
    return { status: 'expired' };
  }

  const query = {
    origin: alert.origin,
    destination: alert.destination,
    departDate: window.start,
    returnDate: addDays(window.start, alert.nights),
    flexDays: window.flexDays,
    currency: alert.currency,
  };
  const load = () => deps.flights.cheapestRoundTrip(query);
  const limiter = deps.limiter;
  const quote = await cached(
    deps.cache,
    `flight:${deps.flights.name}:${query.origin}:${query.destination}:${query.departDate}:${query.returnDate}:${query.flexDays}:${query.currency}`,
    deps.cacheTtlSeconds ?? 3600,
    limiter ? () => limiter.run(load) : load,
  );

  const baseline = await deps.store.baselinePrice(alert.id);
  await deps.store.recordCheck(alert.id, quote, deps.flights.name, now);
  const price = quote?.pricePerPersonCents ?? null;

  const decision = evaluateAlert(alert, price, baseline, now, deps.cooldownHours);
  const step = deps.buyAdvice ? await deps.buyAdvice(alert, now).catch(() => null) : null;
  const cooldownMs = (deps.cooldownHours ?? DEFAULT_NOTIFY_COOLDOWN_HOURS) * 3_600_000;
  const cooling =
    !!alert.lastNotifiedAt && now.getTime() - alert.lastNotifiedAt.getTime() < cooldownMs;
  const withAdvice = !!step?.notify && !!quote && deps.notify !== false && !cooling;
  const finish = async (sent: boolean) => {
    if (step) await step.done(sent).catch(() => undefined);
  };

  if (decision.notify && quote && deps.notify !== false) {
    const base = deps.buildMessage(alert, decision, quote);
    const message = withAdvice && step ? { ...base, text: `${base.text}\n\n${step.line()}` } : base;
    const dispatch = await dispatchNotification(
      alert.channels,
      alert.recipient,
      message,
      deps.notifiers,
    );
    if (dispatch.sent) await deps.store.recordNotified(alert.id, quote.pricePerPersonCents, now);
    await finish(withAdvice && dispatch.sent);
    return { status: 'checked', priceCents: price, decision, dispatch };
  }
  if (withAdvice && step) {
    const dispatch = await dispatchNotification(
      alert.channels,
      alert.recipient,
      step.message(),
      deps.notifiers,
    );
    await finish(dispatch.sent);
    return { status: 'checked', priceCents: price, decision, dispatch };
  }
  await finish(false);
  return { status: 'checked', priceCents: price, decision, dispatch: null };
}
