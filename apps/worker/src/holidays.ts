import {
  CHANNEL_PRIORITY,
  DEFAULT_DISPLAY_CURRENCY,
  WEEKEND_DEFAULT_ORIGIN,
  WEEKEND_DEFAULT_PASSPORT,
  dispatchNotification,
  dueHolidayReminder,
  holidayToday,
  holidayTripsCacheKey,
  isDisplayCurrency,
  parseVisaLeadDays,
  pickHolidayTrips,
  type Cache,
  type HolidayTripsResult,
  type Notifier,
} from '@travelapp/core';
import { holidayRepo, notificationRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildHolidayReminderMessage,
  formatMoney,
  getMessages,
  isLocale,
  regionName,
} from '@travelapp/i18n';

export interface HolidayReminderDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  /** The web search cache (same Redis keys); missing / failing → message without prices. */
  cache?: Cache;
  now?: Date;
  batchSize?: number;
  /** Our own visa buffer (VISA_LEAD_DAYS_DEFAULT), never an official figure. */
  defaultLeadDays?: number;
  /** Tests: only these users are looked at. */
  onlyUserIds?: ReadonlySet<string>;
}

/**
 * holiday-reminders (hourly): 8 and 6 weeks before a published rest span, from 10:00 Baku, plus
 * one "just announced" (≥ 21 days ahead) and one "dates changed" message. Opt-in only; the log
 * row is written first, so a step is never sent twice. Deals come from the cached search only
 * (no provider call here); a visa-required trip whose lead-time check fails is left out.
 */
export async function runHolidayReminders(deps: HolidayReminderDeps) {
  const now = deps.now ?? new Date();
  const summary = { periods: 0, checked: 0, due: 0, sent: 0, undelivered: 0, failed: 0 };
  const periods = await holidayRepo.reminderPeriods(deps.db, now);
  summary.periods = periods.length;
  if (!periods.length) return summary;
  const today = holidayToday(now);
  const leadDays = deps.defaultLeadDays ?? parseVisaLeadDays(process.env.VISA_LEAD_DAYS_DEFAULT);

  let cursor: string | null = null;
  for (;;) {
    const users = await holidayRepo.reminderUsers(deps.db, cursor, deps.batchSize ?? 500);
    if (!users.length) break;
    cursor = users[users.length - 1]?.userId ?? null;
    const batch = users.filter((u) => !deps.onlyUserIds || deps.onlyUserIds.has(u.userId));
    if (!batch.length) continue;
    const logs = await holidayRepo.reminderLogs(
      deps.db,
      periods.map((p) => p.id),
      batch.map((u) => u.userId),
    );
    for (const u of batch) {
      for (const p of periods) {
        if (u.kinds.length && !u.kinds.includes(p.kind)) continue;
        summary.checked++;
        try {
          const log = logs.filter((l) => l.userId === u.userId && l.periodId === p.id);
          const step = dueHolidayReminder(p, log, now);
          if (!step) continue;
          const claimed = await holidayRepo.claimReminder(deps.db, {
            periodId: p.id,
            userId: u.userId,
            step,
            restStart: p.restStart,
            now,
          });
          if (!claimed) continue;
          summary.due++;
          const target = await notificationRepo.recipientFor(deps.db, u.userId);
          if (!target) {
            summary.undelivered++;
            continue;
          }
          const locale = isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
          const t = getMessages(locale);
          let deals: { country: string; visa: string; amount: string }[] = [];
          if (step !== 'changed' && deps.cache) {
            const currency = isDisplayCurrency(u.user.currency)
              ? u.user.currency
              : DEFAULT_DISPLAY_CURRENCY;
            const key = holidayTripsCacheKey({
              origin: u.user.homeAirport ?? WEEKEND_DEFAULT_ORIGIN,
              passport: u.user.passports[0]?.countryCode ?? WEEKEND_DEFAULT_PASSPORT,
              currency,
              periodId: p.id,
              restStart: p.restStart,
            });
            const cached = await deps.cache.get<HolidayTripsResult>(key).catch(() => undefined);
            if (cached)
              deals = pickHolidayTrips(cached, 'all', { today, defaultLeadDays: leadDays })
                .filter((o) => o.lead?.ok !== false)
                .slice(0, 3)
                .map((o) => ({
                  country: regionName(locale, o.destinationCode),
                  visa: t.visaType[o.visa.type],
                  amount: formatMoney(locale, o.totalCents, cached.currency),
                }));
          }
          const result = await dispatchNotification(
            CHANNEL_PRIORITY,
            target.recipient,
            buildHolidayReminderMessage(locale, {
              step,
              names: p.names,
              restStart: p.restStart,
              restEnd: p.restEnd,
              deals,
              url: `${deps.siteUrl}/${locale}/holidays/${p.id}`,
            }),
            deps.notifiers,
          );
          if (result.sent) summary.sent++;
          else summary.undelivered++;
        } catch (e) {
          summary.failed++;
          console.warn('[holidays] reminder failed:', e instanceof Error ? e.message : 'error');
        }
      }
    }
  }
  return summary;
}
