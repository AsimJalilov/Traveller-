import {
  dispatchNotification,
  isReportVisible,
  shouldNotifyWatcher,
  type AppointmentAvailabilityProvider,
  type Channel,
  type Notifier,
} from '@travelapp/core';
import { checklistRepo, reminderRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildReminderMessage,
  buildSlotMessage,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';

export interface VisaJobDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  log?: (line: string) => void;
}

const localeOf = (l: string): Locale => (isLocale(l) ? l : DEFAULT_LOCALE);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Where a notification points: the admin-verified official appointment page when there is one,
 * otherwise our checklist page. Never a URL supplied by a user.
 */
function linkResolver(deps: VisaJobDeps) {
  const memo = new Map<string, Promise<{ official: string | null; slug: string | null }>>();
  return async (passport: string, destination: string, locale: Locale) => {
    const key = `${passport}-${destination}`;
    if (!memo.has(key))
      memo.set(
        key,
        checklistRepo.getChecklist(deps.db, passport, destination).then((c) => ({
          official: c?.appointmentUrl ?? null,
          slug: c?.destination.slug ?? null,
        })),
      );
    const { official, slug } = await (memo.get(key) as Promise<{
      official: string | null;
      slug: string | null;
    }>);
    return official ?? `${deps.siteUrl}/${locale}/visa/${slug ?? ''}`;
  };
}

export interface ReminderRunSummary {
  due: number;
  sent: number;
  failed: number;
}

/** Sends every reminder whose time has come, then schedules its next run. */
export async function runDueReminders(deps: VisaJobDeps): Promise<ReminderRunSummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const due = await reminderRepo.dueReminders(deps.db, now);
  const link = linkResolver(deps);
  const summary = { due: due.length, sent: 0, failed: 0 };
  for (const r of due) {
    let sent = false;
    try {
      const locale = localeOf(r.user.locale);
      const message = buildReminderMessage(locale, {
        countryName: regionName(locale, r.destinationCode),
        url: await link(r.passportCountryCode, r.destinationCode, locale),
      });
      const result = await dispatchNotification(
        r.channels as Channel[],
        reminderRepo.toRecipient(r.user),
        message,
        deps.notifiers,
      );
      sent = result.sent;
      if (!sent)
        log(
          `[reminders] ${r.id}: not delivered (${result.errors.join('; ') || 'no reachable channel'})`,
        );
    } catch (e) {
      log(`[reminders] ${r.id}: failed: ${errText(e)}`);
    }
    if (sent) summary.sent++;
    else summary.failed++;
    // Always move on to the next run so one broken reminder never loops.
    await reminderRepo.markReminderRun(deps.db, r, sent, now);
  }
  return summary;
}

export interface SlotFanoutSummary {
  reports: number;
  notified: number;
  throttled: number;
  /** Reports voted down or expired before fan-out: closed without notifying. */
  skipped: number;
  failed: number;
}

/** Notifies watchers about new slot reports (reporter excluded, max one per watcher per 30 min). */
export async function runSlotFanout(deps: VisaJobDeps): Promise<SlotFanoutSummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const reports = await reminderRepo.pendingReports(deps.db);
  const link = linkResolver(deps);
  const summary: SlotFanoutSummary = {
    reports: reports.length,
    notified: 0,
    throttled: 0,
    failed: 0,
    skipped: 0,
  };
  for (const report of reports) {
    // Voted down or already out of date before we got to it: close it without notifying anyone.
    if (!isReportVisible(report, now)) {
      await reminderRepo.markReportNotified(deps.db, report.id, now);
      summary.skipped++;
      continue;
    }
    const watchers = await reminderRepo.watchersFor(
      deps.db,
      report.passportCountryCode,
      report.destinationCode,
      report.reporterId,
    );
    for (const w of watchers) {
      if (!shouldNotifyWatcher(w.lastNotifiedAt, now)) {
        summary.throttled++;
        continue;
      }
      try {
        const locale = localeOf(w.user.locale);
        const message = buildSlotMessage(locale, {
          countryName: regionName(locale, report.destinationCode),
          slotDate: report.slotDate.toISOString().slice(0, 10),
          slotTime: report.slotTime,
          centre: report.centre,
          official: report.source === 'official',
          url: await link(report.passportCountryCode, report.destinationCode, locale),
        });
        const r = await dispatchNotification(
          w.channels as Channel[],
          reminderRepo.toRecipient(w.user),
          message,
          deps.notifiers,
        );
        if (r.sent) {
          summary.notified++;
          await reminderRepo.markWatcherNotified(deps.db, w.id, now);
        } else summary.failed++;
      } catch (e) {
        summary.failed++;
        log(`[slots] watcher ${w.id}: failed: ${errText(e)}`);
      }
    }
    await reminderRepo.markReportNotified(deps.db, report.id, now);
  }
  return summary;
}

/**
 * Pulls slots from an official availability source (if one is configured) for every destination
 * someone follows, and stores new ones as official reports for the fan-out above.
 */
export async function runOfficialAvailability(
  deps: VisaJobDeps & { provider: AppointmentAvailabilityProvider },
): Promise<{ checked: number; added: number }> {
  const now = deps.now ?? new Date();
  const pairs = await deps.db.slotWatch.findMany({
    distinct: ['passportCountryCode', 'destinationCode'],
    select: { passportCountryCode: true, destinationCode: true },
  });
  let added = 0;
  for (const p of pairs) {
    const slots = await deps.provider.getAvailableSlots(p.passportCountryCode, p.destinationCode);
    for (const s of slots) {
      const r = { ...p, slotDate: s.slotDate, slotTime: s.slotTime };
      if (await reminderRepo.reportExists(deps.db, r, new Date(now.getTime() - 24 * 3_600_000)))
        continue;
      await reminderRepo.createReport(deps.db, null, { ...r, centre: s.centre }, 'official');
      added++;
    }
  }
  return { checked: pairs.length, added };
}
