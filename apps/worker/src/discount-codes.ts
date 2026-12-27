import {
  CHANNEL_PRIORITY,
  discountToday,
  dispatchNotification,
  type Notifier,
} from '@travelapp/core';
import { discountCodeRepo, reminderRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildDiscountCodeNotice,
  discountReasonText,
  isLocale,
  type DiscountCodeNoticeInput,
  type Locale,
} from '@travelapp/i18n';

export interface DiscountJobDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  log?: (line: string) => void;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Daily at 03:10 Asia/Baku: codes past their expiry leave the list, "probably not working" is
 * set or cleared, ended codes older than 180 days are deleted with their rows, and public codes
 * with a "worked" answer that end in 3 days get one `expiring` notice queued.
 */
export async function runDiscountCodeDaily(deps: Pick<DiscountJobDeps, 'db' | 'now'>) {
  const now = deps.now ?? new Date();
  const e = await discountCodeRepo.expireAndMarkStale(deps.db, now);
  const purged = await discountCodeRepo.purgeEnded(deps.db, now);
  const expiringQueued = await discountCodeRepo.queueExpiringNotices(deps.db, now);
  return { ...e, purged, expiringQueued };
}

type Notice = Awaited<ReturnType<typeof discountCodeRepo.unsentNotices>>[number];

/**
 * Every 10 minutes: notices to posters on the existing channels. "Claimed" notices are merged
 * per user and sent at most once per Baku day ("3 of your codes were claimed today"). Messages
 * name the brand, category and percent — never the code.
 */
export async function runDiscountCodeNotices(deps: DiscountJobDeps) {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const s = { pending: 0, notified: 0, failed: 0, waiting: 0 };
  const notices = await discountCodeRepo.unsentNotices(deps.db);
  s.pending = notices.length;

  const send = async (n: Notice, build: (locale: Locale) => DiscountCodeNoticeInput) => {
    try {
      const locale = isLocale(n.user.locale) ? n.user.locale : DEFAULT_LOCALE;
      const r = await dispatchNotification(
        CHANNEL_PRIORITY,
        reminderRepo.toRecipient(n.user),
        buildDiscountCodeNotice(locale, build(locale)),
        deps.notifiers,
      );
      if (r.sent) s.notified++;
      else {
        s.failed++;
        log(
          `[discount-codes] notice ${n.id}: not delivered (${r.errors.join('; ') || 'no channel'})`,
        );
      }
    } catch (e) {
      s.failed++;
      log(`[discount-codes] notice ${n.id}: failed: ${errText(e)}`);
    }
  };
  const mineUrl = (locale: Locale, id?: string) =>
    `${deps.siteUrl}/${locale}/discount-codes/mine${id ? `?highlight=${id}` : ''}`;

  const claimed = new Map<string, Notice[]>();
  for (const n of notices) {
    if (n.kind === 'claimed') {
      claimed.set(n.userId, [...(claimed.get(n.userId) ?? []), n]);
      continue;
    }
    const c = n.code;
    if (!c) {
      // The code was deleted meanwhile: nothing to say.
      await discountCodeRepo.markNoticesSent(deps.db, [n.id], now);
      continue;
    }
    if (n.kind === 'approved' || n.kind === 'expiring') {
      await send(n, (locale) => ({
        kind: n.kind as 'approved' | 'expiring',
        brand: c.brand,
        category: c.category,
        percent: c.percent,
        url: mineUrl(locale, c.id),
      }));
    } else if (n.kind === 'rejected' || n.kind === 'hidden') {
      await send(n, (locale) => ({
        kind: n.kind as 'rejected' | 'hidden',
        brand: c.brand,
        reason: discountReasonText(locale, c.statusReason),
        url: mineUrl(locale, c.id),
      }));
    }
    await discountCodeRepo.markNoticesSent(deps.db, [n.id], now);
  }

  const today = discountToday(now);
  for (const [userId, list] of claimed) {
    const last = await discountCodeRepo.lastSentClaimNotice(deps.db, userId);
    if (last?.sentAt && discountToday(last.sentAt) === today) {
      s.waiting += list.length;
      continue;
    }
    const first = list[0];
    if (!first) continue;
    await send(first, (locale) => ({
      kind: 'claimed',
      count: list.length,
      url: mineUrl(locale, list.length === 1 ? (first.codeId ?? undefined) : undefined),
    }));
    await discountCodeRepo.markNoticesSent(
      deps.db,
      list.map((n) => n.id),
      now,
    );
  }
  return s;
}
