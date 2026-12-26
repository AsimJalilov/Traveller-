import {
  adviceForAlert,
  localDay,
  shouldNotifyBuyAdvice,
  type BuyAdvice,
  type BuyAdviceStep,
  type Cache,
} from '@travelapp/core';
import { alertRepo, type PriceAlert, type PrismaClient } from '@travelapp/db';
import { buildBuyAdviceMessage, type Locale } from '@travelapp/i18n';

const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface PreparedBuyAdvice {
  advice: BuyAdvice | null;
  /** Send the one-time "buy now" message with this check. */
  notify: boolean;
  /** Latest price in the advice window (alert currency). */
  latestCents: number | null;
  /**
   * Stores the outcome. A buy message that could not go out now (cooldown, no channel) keeps
   * the previous state, so the next check tries again; otherwise the new state is stored.
   */
  done: (sent: boolean) => Promise<void>;
}

/** "When to buy" for one watch after its check was recorded (same window as web and API). */
export async function prepareBuyAdvice(
  db: PrismaClient,
  alert: Pick<
    PriceAlert,
    | 'id'
    | 'origin'
    | 'destination'
    | 'currency'
    | 'departFrom'
    | 'departTo'
    | 'notifyBuyAdvice'
    | 'buyAdviceState'
    | 'buyAdviceNotifiedAt'
  >,
  opts: { now: Date; cache?: Cache; checkHours?: number },
): Promise<PreparedBuyAdvice> {
  const [snapshots, route] = await Promise.all([
    alertRepo.adviceChecks(db, alert.id, opts.now),
    alertRepo.loadRouteLateRise(db, opts.cache, alert, opts.now),
  ]);
  const advice = adviceForAlert({
    snapshots,
    currency: alert.currency,
    departFrom: iso(alert.departFrom),
    departTo: iso(alert.departTo),
    now: opts.now,
    today: localDay(opts.now),
    routeLateRise: route,
    checkHours: opts.checkHours,
  });
  const next = advice?.state ?? null;
  const latestCents =
    snapshots.find((s) => s.priceCents !== null && s.currency === alert.currency)?.priceCents ??
    null;
  const notify =
    shouldNotifyBuyAdvice(alert.buyAdviceState, next, alert) &&
    latestCents !== null &&
    !!advice?.reasons[0];
  return {
    advice,
    notify,
    latestCents,
    done: async (sent) => {
      if (sent) await alertRepo.recordBuyAdvice(db, alert.id, 'buy', opts.now);
      else if (!notify) await alertRepo.recordBuyAdvice(db, alert.id, next);
    },
  };
}

/** The alert pipeline's step (see `CheckAlertDeps.buyAdvice`). */
export function buyAdviceStep(
  db: PrismaClient,
  alert: Parameters<typeof prepareBuyAdvice>[1],
  opts: {
    cache?: Cache;
    checkHours?: number;
    locale: Locale;
    /** Alert currency → display currency. */
    money: (cents: number) => number;
    currency: string;
    destinationName: string | null;
    url: string;
  },
) {
  return async (_record: unknown, now: Date): Promise<BuyAdviceStep | null> => {
    const p = await prepareBuyAdvice(db, alert, {
      now,
      cache: opts.cache,
      checkHours: opts.checkHours,
    });
    const reason = p.advice?.reasons[0];
    const message = () =>
      buildBuyAdviceMessage(opts.locale, {
        origin: alert.origin,
        destination: alert.destination,
        destinationName: opts.destinationName,
        reason: reason ?? { code: 'noPrices', params: {} },
        priceCents: opts.money(p.latestCents ?? 0),
        currency: opts.currency,
        url: opts.url,
      });
    return { notify: p.notify, message, line: () => message().text, done: p.done };
  };
}
