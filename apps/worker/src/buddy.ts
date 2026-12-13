import { CHANNEL_PRIORITY, dispatchNotification, type Notifier } from '@travelapp/core';
import { chatRepo, planRepo, reminderRepo, type PrismaClient } from '@travelapp/db';
import { DEFAULT_LOCALE, buildBuddyMessage, isLocale } from '@travelapp/i18n';

export interface BuddyJobDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  log?: (line: string) => void;
}

export interface BuddyNotifySummary {
  requests: number;
  decisions: number;
  chats: number;
  notified: number;
  skipped: number;
  failed: number;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Tells planners about new join requests and requesters about the answer.
 * Each request is announced once per side, whatever the outcome: the plan page shows it anyway.
 */
export async function runBuddyNotifications(deps: BuddyJobDeps): Promise<BuddyNotifySummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const s = { requests: 0, decisions: 0, chats: 0, notified: 0, skipped: 0, failed: 0 };

  const send = async (
    id: string,
    user: Parameters<typeof reminderRepo.toRecipient>[0] & { locale: string | null },
    build: (locale: typeof DEFAULT_LOCALE) => ReturnType<typeof buildBuddyMessage>,
  ) => {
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
        log(`[buddy] request ${id}: not delivered (${r.errors.join('; ') || 'no channel'})`);
      }
    } catch (e) {
      s.failed++;
      log(`[buddy] request ${id}: failed: ${errText(e)}`);
    }
  };

  for (const req of await planRepo.requestsToAnnounce(deps.db)) {
    s.requests++;
    // Already answered or withdrawn before we got to it: nothing new for the planner.
    if (req.status !== 'pending') s.skipped++;
    else
      await send(req.id, req.plan.owner, (locale) =>
        buildBuddyMessage(locale, {
          kind: 'request',
          name: req.requester.displayName ?? '',
          destinationCode: req.plan.destinationCode,
          url: `${deps.siteUrl}/${locale}/buddy/plans/${req.planId}`,
        }),
      );
    await planRepo.markOwnerNotified(deps.db, req.id, now);
  }

  for (const req of await planRepo.decisionsToAnnounce(deps.db)) {
    s.decisions++;
    await send(req.id, req.requester, (locale) =>
      buildBuddyMessage(locale, {
        kind: req.status === 'accepted' ? 'accepted' : 'declined',
        name: req.plan.owner.displayName ?? '',
        destinationCode: req.plan.destinationCode,
        url: `${deps.siteUrl}/${locale}/buddy/plans/${req.planId}`,
      }),
    );
    await planRepo.markRequesterNotified(deps.db, req.id, now);
  }

  // New chat messages: one notice per conversation until the recipient reads it.
  for (const c of await chatRepo.chatsToNotify(deps.db, now)) {
    s.chats++;
    const recipient = await deps.db.user.findUnique({
      where: { id: c.recipientId },
      include: { pushSubscriptions: true },
    });
    if (recipient)
      await send(c.requestId, recipient, (locale) =>
        buildBuddyMessage(locale, {
          kind: 'chat',
          name: c.senderName,
          destinationCode: c.destinationCode,
          url: `${deps.siteUrl}/${locale}/buddy/chat/${c.requestId}`,
        }),
      );
    else s.skipped++;
    await chatRepo.markChatNotified(deps.db, c.requestId, c.recipientId, now);
  }
  return s;
}
