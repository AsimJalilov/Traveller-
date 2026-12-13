import { CHANNEL_PRIORITY, dispatchNotification, type Notifier } from '@travelapp/core';
import {
  NOTIFY_STATUSES,
  buildSubmissionEmail,
  isContactUsable,
  type ClaimMailer,
  type ClaimStatus,
} from '@travelapp/core/compensation';
import { airlineRepo, claimRepo, reminderRepo, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildClaimStatusMessage,
  isLocale,
  type ClaimNotifyStatus,
} from '@travelapp/i18n';

export interface ClaimJobDeps {
  db: PrismaClient;
  mailer: ClaimMailer;
  notifiers: readonly Notifier[];
  siteUrl: string;
  /** Where airlines reply (the platform's claims inbox). */
  replyTo: string | null;
  /** The platform's bank details for the airline's payment. */
  paymentDetails?: string | null;
  now?: Date;
  log?: (line: string) => void;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export interface SubmissionSummary {
  pending: number;
  sent: number;
  waitingForContact: number;
  failed: number;
}

/**
 * Sends signed claims to the airline's verified claims address. Claims never leave before the
 * passenger signed; without a verified (≤30 days) address they wait in needs_contact.
 */
export async function runClaimSubmissions(deps: ClaimJobDeps): Promise<SubmissionSummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const claims = await claimRepo.claimsToSubmit(deps.db);
  const summary = { pending: claims.length, sent: 0, waitingForContact: 0, failed: 0 };
  const contacts = new Map<string, Awaited<ReturnType<typeof airlineRepo.getAirlineContact>>>();
  for (const raw of claims) {
    if (!contacts.has(raw.carrier))
      contacts.set(raw.carrier, await airlineRepo.getAirlineContact(deps.db, raw.carrier));
    const contact = contacts.get(raw.carrier) ?? null;
    if (!isContactUsable(contact, now)) {
      await claimRepo.markNeedsContact(deps.db, raw.id);
      summary.waitingForContact++;
      continue;
    }
    if (!raw.signedAt || !raw.signatureHash || !raw.signatureName) {
      log(`[claims] ${raw.id}: signature missing, skipped`);
      summary.failed++;
      continue;
    }
    if (!(await claimRepo.beginSubmission(deps.db, raw.id, contact.claimsEmail, now))) continue;
    try {
      const c = claimRepo.decryptClaim(raw);
      const email = buildSubmissionEmail(
        {
          claimId: c.id,
          passengerName: c.passengerName,
          bookingRef: c.bookingRef,
          flightNumber: c.flightNumber,
          flightDate: isoDay(c.flightDate),
          fromIata: c.fromIata,
          toIata: c.toIata,
          letter: c.letter,
          signatureName: c.signatureName ?? '',
          signedAt: raw.signedAt,
          signatureHash: raw.signatureHash,
          feePercent: raw.feePercent,
        },
        contact.claimsEmail,
        deps.replyTo,
        deps.paymentDetails ?? null,
      );
      const messageId = await deps.mailer.send(email);
      await claimRepo.completeSubmission(deps.db, c.id, messageId);
      summary.sent++;
    } catch (e) {
      await claimRepo.abortSubmission(deps.db, raw.id);
      log(`[claims] ${raw.id}: sending failed, will retry: ${errText(e)}`);
      summary.failed++;
    }
  }
  return summary;
}

export interface ClaimNotifySummary {
  events: number;
  notified: number;
  skipped: number;
  failed: number;
}

/** Tells passengers about each new step of their claim (Telegram → push → email). */
export async function runClaimNotifications(deps: ClaimJobDeps): Promise<ClaimNotifySummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const events = await claimRepo.pendingClaimEvents(deps.db);
  const summary = { events: events.length, notified: 0, skipped: 0, failed: 0 };
  for (const ev of events) {
    if (!NOTIFY_STATUSES.includes(ev.status as ClaimStatus)) {
      summary.skipped++;
    } else {
      try {
        const user = ev.claim.user;
        const locale = isLocale(user.locale) ? user.locale : DEFAULT_LOCALE;
        const message = buildClaimStatusMessage(locale, {
          flightNumber: ev.claim.flightNumber,
          flightDate: isoDay(ev.claim.flightDate),
          status: ev.status as ClaimNotifyStatus,
          note: ev.note,
          payoutMinor: ev.claim.payoutMinor,
          currency: ev.claim.currency,
          url: `${deps.siteUrl}/${locale}/compensation/claims/${ev.claim.id}`,
        });
        const r = await dispatchNotification(
          CHANNEL_PRIORITY,
          reminderRepo.toRecipient(user),
          message,
          deps.notifiers,
        );
        if (r.sent) summary.notified++;
        else {
          summary.failed++;
          log(`[claims] event ${ev.id}: not delivered (${r.errors.join('; ') || 'no channel'})`);
        }
      } catch (e) {
        summary.failed++;
        log(`[claims] event ${ev.id}: failed: ${errText(e)}`);
      }
    }
    // Always mark: the claim page shows the timeline anyway, and a broken event must not loop.
    await claimRepo.markEventNotified(deps.db, ev.id, now);
  }
  return summary;
}
