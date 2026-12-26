import { PREMIUM } from '@travelapp/core/billing';
import {
  CachedRates,
  DEFAULT_ALERT_CHECK_HOURS,
  MockCurrencyRateProvider,
  checkAlert,
  convertCents,
  isDisplayCurrency,
  parseHours,
  type Cache,
  type FlightProvider,
  type Notifier,
  type RateLimiter,
} from '@travelapp/core';
import { PrismaAlertStore, alertRepo, type PrismaClient } from '@travelapp/db';
import { buildAlertMessage, isLocale, regionName, DEFAULT_LOCALE } from '@travelapp/i18n';
import { buyAdviceStep } from './buy-advice';

export interface AlertRunDeps {
  db: PrismaClient;
  flights: FlightProvider;
  notifiers: readonly Notifier[];
  cache?: Cache;
  cacheTtlSeconds?: number;
  limiter?: RateLimiter;
  /** Exchange rates for showing prices in each user's currency (mock rates if omitted). */
  rates?: CachedRates;
  siteUrl: string;
  intervalHours?: number;
  premiumIntervalHours?: number;
  now?: Date;
  log?: (line: string) => void;
}

export interface AlertRunSummary {
  due: number;
  checked: number;
  expired: number;
  notified: number;
  failed: number;
}

/** Checks every alert that is due. One failing alert never stops the others. */
export async function runAlertChecks(deps: AlertRunDeps): Promise<AlertRunSummary> {
  const log = deps.log ?? console.log;
  const now = deps.now ?? new Date();
  const interval =
    deps.intervalHours ??
    parseHours(process.env.ALERT_CHECK_INTERVAL_HOURS, DEFAULT_ALERT_CHECK_HOURS);
  const premiumInterval =
    deps.premiumIntervalHours ??
    parseHours(process.env.ALERT_CHECK_INTERVAL_HOURS_PREMIUM, PREMIUM.alertCheckHours);
  const due = await alertRepo.dueAlerts(deps.db, interval, now, 200, premiumInterval);
  const store = new PrismaAlertStore(deps.db);
  const rates = await (deps.rates ?? new CachedRates(new MockCurrencyRateProvider())).get(now);
  const summary: AlertRunSummary = {
    due: due.length,
    checked: 0,
    expired: 0,
    notified: 0,
    failed: 0,
  };

  await Promise.all(
    due.map(async (a) => {
      const locale = isLocale(a.user.locale) ? a.user.locale : DEFAULT_LOCALE;
      // Amounts in the user's currency; the alert's own currency if a rate is missing.
      const wanted = isDisplayCurrency(a.user.currency) ? a.user.currency : a.currency;
      const shown = convertCents(100, a.currency, wanted, rates) === null ? a.currency : wanted;
      const money = (c: number) => convertCents(c, a.currency, shown, rates) ?? c;
      const destinationName = a.countryCode ? regionName(locale, a.countryCode) : null;
      const url = `${deps.siteUrl}/${locale}/alerts/${a.id}`;
      try {
        const r = await checkAlert(alertRepo.toAlertRecord(a, a.user), {
          flights: deps.flights,
          store,
          notifiers: deps.notifiers,
          cache: deps.cache,
          cacheTtlSeconds: deps.cacheTtlSeconds,
          limiter: deps.limiter,
          now,
          // "When to buy": state after every check; one "buy now" message when it turns to buy
          // (switch on, any plan), merged into the price alert message when both are due.
          buyAdvice: buyAdviceStep(deps.db, a, {
            cache: deps.cache,
            checkHours: interval,
            locale,
            money,
            currency: shown,
            destinationName,
            url,
          }),
          buildMessage: (alert, decision, quote) =>
            buildAlertMessage(locale, {
              origin: alert.origin,
              destination: alert.destination,
              destinationName,
              priceCents: money(quote.pricePerPersonCents),
              targetCents: money(alert.maxPriceCents),
              currency: shown,
              departDate: quote.departDate,
              returnDate: quote.returnDate,
              reason: decision.reason ?? 'target',
              referenceCents:
                decision.referenceCents === null ? null : money(decision.referenceCents),
              url,
            }),
        });
        if (r.status === 'expired') summary.expired++;
        else {
          summary.checked++;
          if (r.dispatch?.sent) summary.notified++;
          if (r.dispatch && !r.dispatch.sent)
            log(
              `[alerts] ${a.id}: not delivered (${r.dispatch.errors.join('; ') || 'no reachable channel'})`,
            );
        }
      } catch (error) {
        summary.failed++;
        log(
          `[alerts] ${a.id}: check failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }),
  );
  return summary;
}
