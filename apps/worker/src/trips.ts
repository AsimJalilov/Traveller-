import {
  CHANNEL_PRIORITY,
  CachedRates,
  MockCurrencyRateProvider,
  TRIP_REMINDER_HOUR,
  checkAlert,
  convertCents,
  dispatchNotification,
  duePriceUpdate,
  dueTransitReminder,
  dueTripReminders,
  checkTransit,
  isDisplayCurrency,
  needsTransitAction,
  summarizeTransit,
  transitCheckEnabled,
  localDay,
  localHour,
  priceMove,
  reminderKey,
  summarizeProgress,
  type Cache,
  type FlightProvider,
  type Notifier,
  type RateLimiter,
  type TripReminderKind,
} from '@travelapp/core';
import {
  PrismaAlertStore,
  alertRepo,
  checklistRepo,
  reminderRepo,
  transitCheckRepo,
  transitRepo,
  tripRepo,
  type PrismaClient,
} from '@travelapp/db';
import { prepareBuyAdvice } from './buy-advice';
import {
  DEFAULT_LOCALE,
  buildTripReminderMessage,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';

export interface TripJobDeps {
  db: PrismaClient;
  flights: FlightProvider;
  notifiers: readonly Notifier[];
  siteUrl: string;
  cache?: Cache;
  cacheTtlSeconds?: number;
  limiter?: RateLimiter;
  rates?: CachedRates;
  now?: Date;
  log?: (line: string) => void;
}

export interface TripReminderSummary {
  /** false before 09:00 Asia/Baku: nothing is sent yet. */
  ran: boolean;
  day: string;
  reminders: number;
  prices: number;
  sent: number;
  /** Claimed but not delivered (no reachable channel or a channel error). */
  undelivered: number;
  failed: number;
}

const localeOf = (l: string): Locale => (isLocale(l) ? l : DEFAULT_LOCALE);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const tripUrl = (siteUrl: string, locale: Locale, id: string) => `${siteUrl}/${locale}/trips/${id}`;

/**
 * Trip reminders (Səfərlərim), run hourly; sends from 09:00 Asia/Baku. Departure (7 / 1 days),
 * checklist (14 / 3 days, required items unticked), hotel (14 days, off by default) and the
 * price update every 3–4 days while the flight is not bought. Each (trip, kind, step) is written
 * to `TripReminderLog` before sending, so a second run never repeats it; a failing trip never
 * stops the others and is not retried in a loop (like the other jobs).
 */
export async function runTripReminders(deps: TripJobDeps): Promise<TripReminderSummary> {
  const now = deps.now ?? new Date();
  const today = localDay(now);
  const summary: TripReminderSummary = {
    ran: false,
    day: today,
    reminders: 0,
    prices: 0,
    sent: 0,
    undelivered: 0,
    failed: 0,
  };
  if (localHour(now) < TRIP_REMINDER_HOUR) return summary;
  summary.ran = true;
  await tripRepo.pauseStartedTripWatches(deps.db, today);
  await runStepReminders(deps, now, today, summary);
  await runPriceUpdates(deps, now, today, summary);
  return summary;
}

async function runStepReminders(
  deps: TripJobDeps,
  now: Date,
  today: string,
  summary: TripReminderSummary,
) {
  const log = deps.log ?? console.log;
  const trips = await tripRepo.reminderCandidates(deps.db, today);
  for (const trip of trips) {
    try {
      const passport = trip.user.passports[0]?.countryCode ?? 'AZ';
      const checklist = trip.remindChecklist
        ? await checklistRepo.getChecklist(deps.db, passport, trip.destinationCode)
        : null;
      const checked = checklist
        ? await checklistRepo.checkedItemIds(deps.db, trip.userId, checklist.id)
        : [];
      const progress = checklist ? summarizeProgress(checklist.items, checked) : null;
      const due = dueTripReminders(
        {
          startDate: iso(trip.startDate),
          createdDay: localDay(trip.createdAt),
          remindDeparture: trip.remindDeparture,
          remindChecklist: trip.remindChecklist,
          remindHotel: trip.remindHotel,
          hotelBooked: trip.hotelBooked,
        },
        today,
        {
          hasChecklist: !!checklist,
          missingRequired: progress ? progress.requiredTotal - progress.requiredDone : 0,
        },
        new Set(trip.reminderLogs.map((l) => reminderKey(l.kind as TripReminderKind, l.step))),
      );
      const locale = localeOf(trip.user.locale);
      const countryName = regionName(locale, trip.destinationCode);
      const url = tripUrl(deps.siteUrl, locale, trip.id);
      for (const r of due) {
        if (!(await tripRepo.claimTripReminder(deps.db, trip.id, r.kind, r.step, now))) continue;
        summary.reminders++;
        const message =
          r.kind === 'checklist'
            ? buildTripReminderMessage(locale, {
                kind: 'checklist',
                countryName,
                daysLeft: r.daysLeft,
                missingRequired: progress ? progress.requiredTotal - progress.requiredDone : 0,
                url,
              })
            : buildTripReminderMessage(locale, {
                kind: r.kind,
                countryName,
                daysLeft: r.daysLeft,
                url,
              });
        await send(deps, trip.user, message, `${trip.id} ${r.kind}:${r.step}`, summary, log);
      }
      const transit = transitCheckEnabled()
        ? dueTransitReminder(
            {
              startDate: iso(trip.startDate),
              createdDay: localDay(trip.createdAt),
              remindDeparture: trip.remindDeparture,
            },
            today,
            new Set(trip.reminderLogs.map((l) => reminderKey(l.kind as TripReminderKind, l.step))),
          )
        : null;
      if (transit) {
        const airport = await transitNeedingAction(deps.db, trip, passport);
        if (
          airport &&
          (await tripRepo.claimTripReminder(deps.db, trip.id, 'transit', transit.step, now))
        ) {
          summary.reminders++;
          const message = buildTripReminderMessage(locale, {
            kind: 'transit',
            countryName,
            airport,
            passportName: regionName(locale, passport),
            url,
          });
          await send(deps, trip.user, message, `${trip.id} transit:${transit.step}`, summary, log);
        }
      }
    } catch (e) {
      summary.failed++;
      log(`[trips] ${trip.id}: reminders failed: ${errText(e)}`);
    }
  }
}

/**
 * Tranzit reminder: the first connection airport that needs a visa / ETA for the passport after
 * the trip's held visas, or null (unknown / ok never send). Published rules only.
 */
async function transitNeedingAction(
  db: PrismaClient,
  trip: {
    id: string;
    userId: string;
    originAirport: string;
    arrivalAirport: string | null;
    destinationCode: string;
    startDate: Date;
    endDate: Date;
    transitAirports: string[];
    transitHeldVisas: string | null;
  },
  passport: string,
): Promise<string | null> {
  const slices = await transitCheckRepo.tripTransitLegs(db, {
    id: trip.id,
    userId: trip.userId,
    originAirport: trip.originAirport,
    arrivalAirport: trip.arrivalAirport,
    destinationCode: trip.destinationCode,
    startDate: iso(trip.startDate),
    endDate: iso(trip.endDate),
    transitAirports: trip.transitAirports,
  });
  if (!slices.some((s) => s.length > 1)) return null;
  const [rules, stat, visas] = await Promise.all([
    transitRepo.publishedTransitRules(db, passport),
    transitCheckRepo.loadTransitStatic(db),
    transitCheckRepo.passportVisaTypes(db, passport),
  ]);
  const held = tripRepo.decryptHeldVisas(trip.transitHeldVisas);
  const results = checkTransit(
    {
      passport,
      slices,
      travelDate: iso(trip.startDate),
      heldVisas: held ? held.visas : null,
      heldResidence: held ? held.residence : null,
    },
    transitCheckRepo.transitContextOf(rules, stat, visas),
  );
  if (!needsTransitAction(summarizeTransit(results).verdict)) return null;
  return results.find((r) => needsTransitAction(r.verdict))?.airport ?? null;
}

async function runPriceUpdates(
  deps: TripJobDeps,
  now: Date,
  today: string,
  summary: TripReminderSummary,
) {
  const log = deps.log ?? console.log;
  const trips = await tripRepo.priceUpdateCandidates(deps.db, today);
  if (trips.length === 0) return;
  const store = new PrismaAlertStore(deps.db);
  const rates = await (deps.rates ?? new CachedRates(new MockCurrencyRateProvider())).get(now);
  for (const trip of trips) {
    const alert = trip.priceAlert;
    if (!alert) continue;
    try {
      const step = duePriceUpdate(
        {
          startDate: iso(trip.startDate),
          createdDay: localDay(trip.createdAt),
          remindPrice: trip.remindPrice,
          flightBought: trip.flightBought,
          priceEveryDays: trip.priceEveryDays,
          lastSentDay: trip.reminderLogs[0]?.step ?? null,
        },
        today,
      );
      if (!step) continue;
      // Current price through the alert pipeline (cache, limiter, PriceSnapshot history);
      // the update message is built here, not by the alert rules.
      const r = await checkAlert(alertRepo.toAlertRecord(alert, trip.user), {
        flights: deps.flights,
        store,
        notifiers: [],
        cache: deps.cache,
        cacheTtlSeconds: deps.cacheTtlSeconds,
        limiter: deps.limiter,
        now,
        notify: false,
        buildMessage: () => {
          throw new Error('not used');
        },
      });
      // No price now: try again at the next run (nothing claimed yet).
      if (r.status !== 'checked' || r.priceCents === null) continue;
      const priceCents = r.priceCents;
      if (!(await tripRepo.claimTripReminder(deps.db, trip.id, 'price', step, now))) continue;
      summary.prices++;

      const locale = localeOf(trip.user.locale);
      const wanted = isDisplayCurrency(trip.user.currency) ? trip.user.currency : alert.currency;
      const shown =
        convertCents(100, alert.currency, wanted, rates) === null ? alert.currency : wanted;
      const money = (c: number) => convertCents(c, alert.currency, shown, rates) ?? c;
      const previous = alert.lastNotifiedPriceCents;
      const move = priceMove(previous, priceCents);
      // "When to buy": the current advice as one extra line; the one-time buy wording when it
      // just turned to buy and the trip's switch is on.
      const buy = await prepareBuyAdvice(deps.db, alert, {
        now,
        cache: deps.cache,
        checkHours: trip.priceEveryDays * 24,
      }).catch(() => null);
      const message = buildTripReminderMessage(locale, {
        kind: 'price',
        origin: alert.origin,
        destination: alert.destination,
        destinationName: regionName(locale, trip.destinationCode),
        priceCents: money(priceCents),
        previousCents: previous === null ? null : money(previous),
        currency: shown,
        direction: move.direction,
        percent: move.percent,
        everyDays: trip.priceEveryDays,
        url: tripUrl(deps.siteUrl, locale, trip.id),
        advice: buy?.advice ? { ...buy.advice, buyNow: buy.notify } : null,
      });
      // The next update compares with this price.
      const sent = await send(deps, trip.user, message, `${trip.id} price:${step}`, summary, log);
      if (sent) await store.recordNotified(alert.id, priceCents, now);
      await buy?.done(sent && buy.notify).catch(() => undefined);
    } catch (e) {
      summary.failed++;
      log(`[trips] ${trip.id}: price update failed: ${errText(e)}`);
    }
  }
}

async function send(
  deps: TripJobDeps,
  user: Parameters<typeof reminderRepo.toRecipient>[0],
  message: ReturnType<typeof buildTripReminderMessage>,
  label: string,
  summary: TripReminderSummary,
  log: (line: string) => void,
) {
  // The user's channel order with fallback: Telegram → push (web + phone) → email.
  const result = await dispatchNotification(
    CHANNEL_PRIORITY,
    reminderRepo.toRecipient(user),
    message,
    deps.notifiers,
  );
  if (result.sent) summary.sent++;
  else {
    summary.undelivered++;
    log(`[trips] ${label}: not delivered (${result.errors.join('; ') || 'no reachable channel'})`);
  }
  return result.sent;
}
