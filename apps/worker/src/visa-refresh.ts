import {
  dispatchNotification,
  type NotificationMessage,
  type Notifier,
  type Recipient,
  type VisaRuleSource,
} from '@travelapp/core';
import { notificationRepo, visaRefreshRepo, type PrismaClient } from '@travelapp/db';
import { buildVisaReviewMessage, isLocale, type Locale } from '@travelapp/i18n';

export interface VisaRefreshDeps {
  db: PrismaClient;
  source: VisaRuleSource;
  notifiers: readonly Notifier[];
  siteUrl: string;
  /** Days between automatic checks (VISA_REFRESH_DAYS, default 15). */
  intervalDays: number;
  /** ADMIN_EMAILS — reached by e-mail even before they have signed in once. */
  adminEmails: ReadonlySet<string>;
  now?: Date;
  /** Limit the check to these passports (tests); default: every passport we hold rules for. */
  passports?: string[];
}

export function parseRefreshDays(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : 15;
}

/** Runs the check for every passport whose last run is older than the interval. */
export async function runVisaRefreshIfDue(deps: VisaRefreshDeps) {
  const now = deps.now ?? new Date();
  const results = [];
  for (const passport of deps.passports ?? (await visaRefreshRepo.refreshPassports(deps.db))) {
    const last = await visaRefreshRepo.lastRunAt(deps.db, passport);
    if (!visaRefreshRepo.isRefreshDue(last, deps.intervalDays, now)) continue;
    results.push(await visaRefreshRepo.runVisaRefresh(deps.db, deps.source, passport, now));
  }
  const notified = await announceVisaReview(deps);
  return { runs: results, notified };
}

export interface AdminNoticeDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  adminEmails: ReadonlySet<string>;
}

/**
 * Sends one notice to every admin (Telegram → push → e-mail), in each admin's language, and to
 * ADMIN_EMAILS addresses that never signed in. Returns how many admins were reached.
 */
export async function notifyAdmins(
  deps: AdminNoticeDeps,
  build: (locale: Locale) => NotificationMessage,
  tag = 'admin',
): Promise<number> {
  const targets: { locale: Locale; recipient: Recipient }[] = [];
  const seenEmails = new Set<string>();
  for (const id of await visaRefreshRepo.adminUserIds(deps.db)) {
    const r = await notificationRepo.recipientFor(deps.db, id);
    if (!r) continue;
    if (r.recipient.email) seenEmails.add(r.recipient.email.toLowerCase());
    targets.push({ locale: isLocale(r.locale) ? r.locale : 'az', recipient: r.recipient });
  }
  for (const email of deps.adminEmails) {
    if (seenEmails.has(email)) continue;
    targets.push({
      locale: 'az',
      recipient: { email, telegramChatId: null, pushSubscriptions: [] },
    });
  }
  let sent = 0;
  for (const t of targets) {
    const result = await dispatchNotification(
      ['telegram', 'push', 'email'],
      t.recipient,
      build(t.locale),
      deps.notifiers,
    );
    if (result.sent) sent++;
    else if (result.errors.length) console.warn(`[${tag}] admin notice failed:`, result.errors);
  }
  return sent;
}

/** Tells every admin (Telegram → push → e-mail) about runs that need a person. */
export async function announceVisaReview(deps: VisaRefreshDeps): Promise<number> {
  const runs = await visaRefreshRepo.runsToAnnounce(deps.db);
  if (runs.length === 0) return 0;
  const failed = runs.every((r) => r.status === 'failed');
  const input = {
    failed,
    error: failed ? (runs.at(-1)?.error ?? null) : null,
    conflicts: runs.reduce((n, r) => n + r.conflicts, 0),
    missing: runs.reduce((n, r) => n + r.missing, 0),
  };

  const sent = await notifyAdmins(
    deps,
    (locale) =>
      buildVisaReviewMessage(locale, {
        ...input,
        url: `${deps.siteUrl}/${locale}/admin/visa-review`,
      }),
    'visa-refresh',
  );
  // The review page shows every open item, so a run is announced once even if nobody was reachable.
  await visaRefreshRepo.markAnnounced(
    deps.db,
    runs.map((r) => r.id),
  );
  return sent;
}
