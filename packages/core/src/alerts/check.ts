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
import { alertWindow, evaluateAlert, type AlertDecision } from './evaluate';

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
  if (!decision.notify || !quote || deps.notify === false)
    return { status: 'checked', priceCents: price, decision, dispatch: null };

  const dispatch = await dispatchNotification(
    alert.channels,
    alert.recipient,
    deps.buildMessage(alert, decision, quote),
    deps.notifiers,
  );
  if (dispatch.sent) await deps.store.recordNotified(alert.id, quote.pricePerPersonCents, now);
  return { status: 'checked', priceCents: price, decision, dispatch };
}
