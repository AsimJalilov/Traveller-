import { format, formatDate, formatMoney } from './format';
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
  reason: 'target' | 'drop';
  referenceCents?: number | null;
  url: string;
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
  const percent =
    i.referenceCents && i.referenceCents > 0
      ? Math.round(((i.referenceCents - i.priceCents) / i.referenceCents) * 100)
      : 0;
  const subject =
    i.reason === 'drop'
      ? format(t.notification.subjectDrop, { route, percent, price })
      : format(t.notification.subjectTarget, { route, price });
  const text = format(t.notification.text, {
    route,
    price,
    dates: `${day(i.departDate)} – ${day(i.returnDate)}`,
    target: money(i.targetCents),
  });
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
