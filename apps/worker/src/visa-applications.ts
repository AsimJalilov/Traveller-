import {
  dispatchNotification,
  dueApplicationReminders,
  localDay,
  type Notifier,
} from '@travelapp/core';
import { notificationRepo, visaApplicationRepo, type PrismaClient } from '@travelapp/db';
import { DEFAULT_LOCALE, buildVisaAppointmentMessage, isLocale, regionName } from '@travelapp/i18n';

export interface ApplicationReminderDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
}

/**
 * visa-application-reminders: "appointment tomorrow" for tracked visa applications, sent from
 * 09:00 Asia/Baku on the day before, once per application and date (log row written first).
 */
export async function runApplicationReminders(deps: ApplicationReminderDeps) {
  const now = deps.now ?? new Date();
  const today = localDay(now);
  const summary = { due: 0, sent: 0, undelivered: 0 };
  for (const app of await visaApplicationRepo.reminderCandidates(deps.db, today)) {
    if (app.user.deletedAt) continue;
    const sent = new Set(app.reminderLogs.map((l) => `${l.kind}:${l.step}`));
    for (const r of dueApplicationReminders(app, now, sent)) {
      if (
        !(await visaApplicationRepo.claimApplicationReminder(deps.db, app.id, r.kind, r.step, now))
      )
        continue;
      summary.due++;
      const target = await notificationRepo.recipientFor(deps.db, app.userId);
      if (!target) {
        summary.undelivered++;
        continue;
      }
      const locale = isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
      const slug = await deps.db.country.findUnique({
        where: { code: app.destinationCode },
        select: { slug: true },
      });
      const result = await dispatchNotification(
        ['telegram', 'push', 'email'],
        target.recipient,
        buildVisaAppointmentMessage(locale, {
          countryName: regionName(locale, app.destinationCode),
          date: r.step,
          url: `${deps.siteUrl}/${locale}/visa/${slug?.slug ?? ''}`,
        }),
        deps.notifiers,
      );
      if (result.sent) summary.sent++;
      else summary.undelivered++;
    }
  }
  return summary;
}
