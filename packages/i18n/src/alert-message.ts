import { format, formatDate, formatMoney } from './format';
import { regionName } from './names';
import { getMessages } from './index';
import { isLocale, negotiateLocale, type Locale } from './locales';

export interface AlertMessageInput {
  origin: string;
  destination: string;
  /** Localized destination name, if known (falls back to the IATA code). */
  destinationName?: string | null;
  priceCents: number;
  targetCents: number;
  currency: string;
  departDate: string;
  returnDate: string;
  reason: 'target' | 'drop' | 'rise';
  referenceCents?: number | null;
  url: string;
}

/** "+68 ₼" / "−68 ₼": amount of a price move with an explicit sign. */
export function signedMoney(locale: Locale, diffCents: number, currency: string) {
  if (diffCents === 0) return formatMoney(locale, 0, currency);
  return `${diffCents > 0 ? '+' : '−'}${formatMoney(locale, Math.abs(diffCents), currency)}`;
}

/** Subject + text of a price alert notification in the user's language. */
export function buildAlertMessage(locale: Locale, i: AlertMessageInput) {
  const t = getMessages(locale).alerts;
  const money = (c: number) => formatMoney(locale, c, i.currency);
  const day = (iso: string) =>
    formatDate(locale, new Date(`${iso}T00:00:00Z`), { day: 'numeric', month: 'short' });
  const to = i.destinationName ? `${i.destinationName} (${i.destination})` : i.destination;
  const route = format(t.list.route, { origin: i.origin, destination: to });
  const price = money(i.priceCents);
  const ref = i.referenceCents && i.referenceCents > 0 ? i.referenceCents : null;
  const diff = ref === null ? 0 : i.priceCents - ref;
  const percent = ref === null ? 0 : Math.abs(Math.round((diff / ref) * 100));
  const change = signedMoney(locale, diff, i.currency);
  const subject =
    i.reason === 'drop'
      ? format(t.notification.subjectDrop, { route, percent, price, change })
      : i.reason === 'rise'
        ? format(t.notification.subjectRise, { route, percent, price, change })
        : format(t.notification.subjectTarget, { route, price });
  const main = format(t.notification.text, {
    route,
    price,
    dates: `${day(i.departDate)} – ${day(i.returnDate)}`,
    target: money(i.targetCents),
  });
  const text =
    ref === null || diff === 0
      ? main
      : `${main} ${format(t.notification.change, { before: money(ref), price, change })}`;
  return { subject, text, url: i.url, linkLabel: t.notification.link };
}

/** Bot replies in the account language, else the Telegram app language (e.g. "ru", "en-US"). */
export function botTexts(locale: string | null | undefined) {
  const l = isLocale(locale) ? locale : negotiateLocale(locale ?? null);
  return getMessages(l).bot;
}

/** Reminder notification ("check {country} appointments") in the user's language. */
export function buildReminderMessage(locale: Locale, i: { countryName: string; url: string }) {
  const t = getMessages(locale).reminders.message;
  return {
    subject: format(t.subject, { country: i.countryName }),
    text: t.text,
    url: i.url,
    linkLabel: t.link,
  };
}

export interface SlotMessageInput {
  countryName: string;
  slotDate: string; // YYYY-MM-DD
  slotTime: string | null;
  centre: string | null;
  official: boolean;
  url: string;
}

/** "Free slot" notification. The link is always the admin-verified official URL, never user input. */
export function buildSlotMessage(locale: Locale, i: SlotMessageInput) {
  const m = getMessages(locale);
  const t = m.slots.message;
  const d = new Date(`${i.slotDate}T00:00:00Z`);
  const date = `${m.reminders.dayShort[d.getUTCDay()]}, ${formatDate(locale, d, { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
  const slot = [i.slotTime ? `${date}, ${i.slotTime}` : date, i.centre].filter(Boolean).join(' · ');
  return {
    subject: format(t.subject, { country: i.countryName, slot }),
    text: format(i.official ? t.textOfficial : t.text, { slot }),
    url: i.url,
    linkLabel: t.link,
  };
}

export type ClaimNotifyStatus =
  | 'needs_contact'
  | 'submitted'
  | 'airline_replied'
  | 'paid'
  | 'payout_sent'
  | 'rejected'
  | 'escalated';

/** Claim progress notification in the passenger's language. */
export function buildClaimStatusMessage(
  locale: Locale,
  i: {
    flightNumber: string;
    flightDate: string; // YYYY-MM-DD
    status: ClaimNotifyStatus;
    note: string | null;
    payoutMinor: number | null;
    currency: string;
    url: string;
  },
) {
  const m = getMessages(locale).claim;
  const date = formatDate(locale, new Date(`${i.flightDate}T00:00:00Z`), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const payout = i.payoutMinor === null ? '' : formatMoney(locale, i.payoutMinor, i.currency);
  const text = format(m.notify.text[i.status], { payout });
  return {
    subject: format(m.notify.subject, { flight: i.flightNumber, date, status: m.status[i.status] }),
    text: i.note ? `${text}\n\n${i.note}` : text,
    url: i.url,
    linkLabel: m.notify.link,
  };
}

export type BuddyNotifyKind = 'request' | 'accepted' | 'declined' | 'chat';

/** Travel buddy: a new join request (to the planner) or the planner's answer (to the requester). */
export function buildBuddyMessage(
  locale: Locale,
  i: { kind: BuddyNotifyKind; name: string; destinationCode: string; url: string },
) {
  const m = getMessages(locale).buddy.notify;
  const destination = regionName(locale, i.destinationCode);
  return {
    subject: format(m[i.kind].subject, { name: i.name, destination }),
    text: m[i.kind].text,
    url: i.url,
    linkLabel: i.kind === 'chat' ? m.chat.link : m.link,
  };
}

export interface VisaReviewMessageInput {
  failed: boolean;
  error: string | null;
  conflicts: number;
  missing: number;
  url: string;
}

/** Admin notice after an automatic visa-data check that needs a person. */
export function buildVisaReviewMessage(locale: Locale, i: VisaReviewMessageInput) {
  const t = getMessages(locale).admin.visaReview.message;
  return {
    subject: i.failed ? t.subjectFailed : format(t.subject, { count: i.conflicts + i.missing }),
    text: i.failed
      ? format(t.textFailed, { error: i.error ?? '?' })
      : format(t.text, { conflicts: i.conflicts, missing: i.missing }),
    url: i.url,
    linkLabel: t.link,
  };
}
