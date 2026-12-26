import {
  CHANNEL_PRIORITY,
  NOTICE_COALESCE_MINUTES,
  dispatchNotification,
  type Notifier,
} from '@travelapp/core';
import { expenseRepo, reminderRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildExpenseNotice,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';

export interface ExpenseJobDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  log?: (line: string) => void;
}

export interface ExpenseNoticeSummary {
  pending: number;
  notified: number;
  skipped: number;
  failed: number;
  waiting: number;
}

type Notice = Awaited<ReturnType<typeof expenseRepo.unsentNotices>>[number];

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function ledgerUrl(siteUrl: string, locale: Locale, l: Notice['ledger']) {
  if (l.trip) return `${siteUrl}/${locale}/trips/${l.trip.id}/expenses`;
  if (l.plan) return `${siteUrl}/${locale}/buddy/plans/${l.plan.id}/expenses`;
  return `${siteUrl}/${locale}/trips`;
}

function tripTitle(locale: Locale, l: Notice['ledger']) {
  const code = l.trip?.destinationCode ?? l.plan?.destinationCode ?? '';
  const country = code ? regionName(locale, code) : '';
  return l.plan?.city ? `${l.plan.city}, ${country}` : country;
}

/**
 * Tells members about expenses that involve them and about settle-ups, on the existing
 * channels (Telegram → push → e-mail). Expense notices to one member about one ledger are
 * merged: they are sent once the oldest is 10 minutes old ("3 new expenses"). Settle-up
 * notices go out on the next run. Nothing is sent to muted, removed or deleted members, and
 * messages never contain descriptions. Each notice is sent at most once.
 */
export async function runExpenseNotices(deps: ExpenseJobDeps): Promise<ExpenseNoticeSummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const s: ExpenseNoticeSummary = { pending: 0, notified: 0, skipped: 0, failed: 0, waiting: 0 };
  const notices = await expenseRepo.unsentNotices(deps.db);
  s.pending = notices.length;
  const groups = new Map<string, Notice[]>();
  for (const n of notices) {
    const key = `${n.participantId}|${n.ledgerId}`;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  const windowMs = NOTICE_COALESCE_MINUTES * 60_000;

  const deliver = async (
    n: Notice,
    build: (locale: Locale) => Parameters<typeof dispatchNotification>[2],
  ) => {
    const user = n.participant.user;
    if (!user) return false;
    try {
      const locale = isLocale(user.locale) ? user.locale : DEFAULT_LOCALE;
      const r = await dispatchNotification(
        CHANNEL_PRIORITY,
        reminderRepo.toRecipient(user),
        build(locale),
        deps.notifiers,
      );
      if (r.sent) s.notified++;
      else {
        s.failed++;
        log(`[expenses] notice ${n.id}: not delivered (${r.errors.join('; ') || 'no channel'})`);
      }
    } catch (e) {
      s.failed++;
      log(`[expenses] notice ${n.id}: failed: ${errText(e)}`);
    }
    return true;
  };

  for (const list of groups.values()) {
    const first = list[0];
    if (!first) continue;
    const p = first.participant;
    // Muted, removed, deleted or unlinked: nothing to send, ever.
    if (!p.user || !p.notify || p.removedAt || p.deletedUser) {
      s.skipped += list.length;
      await expenseRepo.markNoticesSent(
        deps.db,
        list.map((n) => n.id),
        now,
      );
      continue;
    }
    const currency = first.ledger.currency;
    const added = list.filter((n) => n.kind === 'added');
    const others = list.filter((n) => n.kind !== 'added');
    for (const n of others) {
      const name = await expenseRepo.memberName(deps.db, n.actorUserId);
      await deliver(n, (locale) =>
        buildExpenseNotice(locale, {
          kind: n.kind as 'confirmAsk' | 'markedPaid' | 'confirmed' | 'declined',
          trip: tripTitle(locale, n.ledger),
          name,
          amountCents: n.amountCents ?? 0,
          currency,
          url: ledgerUrl(deps.siteUrl, locale, n.ledger),
        }),
      );
      await expenseRepo.markNoticesSent(deps.db, [n.id], now);
    }
    const oldest = added[0];
    if (!oldest) continue;
    if (now.getTime() - oldest.createdAt.getTime() < windowMs) {
      s.waiting += added.length;
      continue;
    }
    if (added.length === 1) {
      const name = await expenseRepo.memberName(deps.db, oldest.actorUserId);
      await deliver(oldest, (locale) =>
        buildExpenseNotice(locale, {
          kind: 'added',
          trip: tripTitle(locale, oldest.ledger),
          name,
          amountCents: oldest.amountCents ?? 0,
          shareCents: oldest.shareCents ?? 0,
          currency,
          category: oldest.category ?? 'other',
          url: ledgerUrl(deps.siteUrl, locale, oldest.ledger),
        }),
      );
    } else {
      const balanceCents = await expenseRepo.participantBalance(deps.db, oldest.ledgerId, p.id);
      await deliver(oldest, (locale) =>
        buildExpenseNotice(locale, {
          kind: 'addedMany',
          trip: tripTitle(locale, oldest.ledger),
          count: added.length,
          balanceCents,
          currency,
          url: ledgerUrl(deps.siteUrl, locale, oldest.ledger),
        }),
      );
    }
    await expenseRepo.markNoticesSent(
      deps.db,
      added.map((n) => n.id),
      now,
    );
  }
  return s;
}
