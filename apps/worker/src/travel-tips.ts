import { CHANNEL_PRIORITY, dispatchNotification, type Notifier } from '@travelapp/core';
import { reminderRepo, travelTipRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildTravelTipNotice,
  isLocale,
  travelTipReasonText,
} from '@travelapp/i18n';

export interface TravelTipJobDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  log?: (line: string) => void;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Daily 03:20 Asia/Baku: hidden tips 180 days after the status change go, with votes and reports. */
export async function runTravelTipsPurge(deps: Pick<TravelTipJobDeps, 'db' | 'now'>) {
  return { purged: await travelTipRepo.purgeHidden(deps.db, deps.now ?? new Date()) };
}

/**
 * Every 10 minutes: notices to authors (hidden after reports, hidden by an admin, restored) in
 * their language on the existing channels. Each is sent once; a notice whose tip is gone is
 * dropped.
 */
export async function runTravelTipNotices(deps: TravelTipJobDeps) {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const s = { pending: 0, notified: 0, failed: 0, skipped: 0 };
  const notices = await travelTipRepo.unsentNotices(deps.db);
  s.pending = notices.length;
  for (const n of notices) {
    const tip = n.tip;
    if (!tip) {
      s.skipped++;
      await travelTipRepo.markNoticesSent(deps.db, [n.id], now);
      continue;
    }
    const locale = isLocale(n.user.locale) ? n.user.locale : DEFAULT_LOCALE;
    const url = `${deps.siteUrl}/${locale}/tips/mine`;
    const msg =
      n.kind === 'hidden_admin'
        ? buildTravelTipNotice(locale, {
            kind: 'hidden_admin',
            title: tip.title,
            reason: travelTipReasonText(locale, tip.statusReason),
            url,
          })
        : buildTravelTipNotice(locale, {
            kind: n.kind === 'restored' ? 'restored' : 'hidden_auto',
            title: tip.title,
            url,
          });
    try {
      const r = await dispatchNotification(
        CHANNEL_PRIORITY,
        reminderRepo.toRecipient(n.user),
        msg,
        deps.notifiers,
      );
      if (r.sent) s.notified++;
      else {
        s.failed++;
        log(`[tips] notice ${n.id}: not delivered (${r.errors.join('; ') || 'no channel'})`);
      }
    } catch (e) {
      s.failed++;
      log(`[tips] notice ${n.id}: failed: ${errText(e)}`);
    }
    await travelTipRepo.markNoticesSent(deps.db, [n.id], now);
  }
  return s;
}
