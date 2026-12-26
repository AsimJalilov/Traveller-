import {
  CHANNEL_PRIORITY,
  TRIP_REMINDER_HOUR,
  checkTrip,
  dispatchNotification,
  duePassportReminder,
  earlierPassportSteps,
  localHour,
  passportOverview,
  passportToday,
  type Notifier,
} from '@travelapp/core';
import {
  SCHENGEN_STATES,
  notificationRepo,
  passportRepo,
  type PrismaClient,
  type PublicPassportRule,
} from '@travelapp/db';
import { DEFAULT_LOCALE, buildPassportExpiryMessage, isLocale, regionName } from '@travelapp/i18n';

export interface PassportReminderDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  batchSize?: number;
  /** Tests: only these users are looked at (others are left untouched). */
  onlyUserIds?: ReadonlySet<string>;
}

const FAILING = new Set(['fails', 'ends_during_trip', 'expired']);

/**
 * passport-reminders (hourly): 9, 6 and 3 months before the passport expires, from 09:00
 * Asia/Baku, once per step (log row written first). Expiry dates are decrypted in memory in
 * batches; no plaintext date or schedule is stored or logged. No channel → counted, not retried.
 */
export async function runPassportReminders(deps: PassportReminderDeps) {
  const now = deps.now ?? new Date();
  const summary = { checked: 0, due: 0, sent: 0, undelivered: 0, failed: 0 };
  if (localHour(now) < TRIP_REMINDER_HOUR) return summary;
  const today = passportToday(now);
  const rulesByPassport = new Map<string, PublicPassportRule[]>();
  const rulesFor = async (code: string) => {
    let r = rulesByPassport.get(code);
    if (!r) rulesByPassport.set(code, (r = await passportRepo.rulesFor(deps.db, code)));
    return r;
  };

  let cursor: string | null = null;
  for (;;) {
    const batch = await passportRepo.reminderBatch(deps.db, cursor, deps.batchSize ?? 500);
    if (!batch.length) break;
    cursor = batch[batch.length - 1]?.id ?? null;
    for (const row of batch) {
      if (deps.onlyUserIds && !deps.onlyUserIds.has(row.userId)) continue;
      summary.checked++;
      try {
        const expiresOn = passportRepo.passportExpiryOf(row);
        if (!expiresOn) continue;
        const step = duePassportReminder({
          expiresOn,
          setDay: passportToday(row.expirySetAt ?? new Date(0)),
          today,
          sent: new Set(row.sentSteps),
        });
        if (!step) continue;
        if (!(await passportRepo.claimPassportReminder(deps.db, row.id, step, now))) continue;
        await passportRepo.markPassportStepsDone(deps.db, row.id, earlierPassportSteps(step), now);
        summary.due++;

        const target = await notificationRepo.recipientFor(deps.db, row.userId);
        if (!target) {
          summary.undelivered++;
          continue;
        }
        const locale = isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
        const rules = await rulesFor(row.countryCode);
        const byDest = new Map(rules.map((r) => [r.destinationCode, r]));
        const trips = await deps.db.trip.findMany({
          where: { userId: row.userId, startDate: { gte: new Date(`${today}T00:00:00Z`) } },
          orderBy: { startDate: 'asc' },
          take: 30,
          select: { destinationCode: true, startDate: true, endDate: true },
        });
        const failing = trips
          .map((t) => ({
            t,
            c: checkTrip({
              expiresOn,
              rule: byDest.get(t.destinationCode) ?? null,
              start: t.startDate.toISOString().slice(0, 10),
              end: t.endDate.toISOString().slice(0, 10),
              today,
            }),
          }))
          .filter((x) => FAILING.has(x.c.status))
          .slice(0, 3);
        const result = await dispatchNotification(
          CHANNEL_PRIORITY,
          target.recipient,
          buildPassportExpiryMessage(locale, {
            step,
            expiresOn,
            blockedCount: passportOverview(expiresOn, rules, today).blocked.length,
            trips: failing.map(({ t }) => ({
              countryName: regionName(locale, t.destinationCode),
              startDate: t.startDate.toISOString().slice(0, 10),
            })),
            url: `${deps.siteUrl}/${locale}/passport`,
            schengenVerified: rules.some((r) =>
              (SCHENGEN_STATES as readonly string[]).includes(r.destinationCode),
            ),
          }),
          deps.notifiers,
        );
        if (result.sent) summary.sent++;
        else summary.undelivered++;
      } catch (e) {
        // Never log the date; only the error kind.
        summary.failed++;
        console.warn('[passport] reminder failed:', e instanceof Error ? e.name : 'error');
      }
    }
  }
  return summary;
}
