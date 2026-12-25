import { format, formatDate } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/** Admin notice: official guide sources changed or became unreachable (nothing was published). */
export function buildGuideSourceMessage(
  locale: Locale,
  i: { changed: number; unreachable: number; url: string },
) {
  const t = getMessages(locale).admin.visaGuide.message;
  return {
    subject: format(t.subject, { count: i.changed + i.unreachable }),
    text: format(t.text, { changed: i.changed, unreachable: i.unreachable }),
    url: i.url,
    linkLabel: t.link,
  };
}

/**
 * "Appointment tomorrow" for a tracked visa application. Only the destination and the date go
 * into the message (no time, place or reference: they are never stored).
 */
export function buildVisaAppointmentMessage(
  locale: Locale,
  i: { countryName: string; date: string; url: string },
) {
  const t = getMessages(locale).visaGuide.tracker.reminderMessage;
  const date = formatDate(locale, new Date(`${i.date}T12:00:00Z`), {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  return {
    subject: format(t.subject, { country: i.countryName }),
    text: format(t.text, { date }),
    url: i.url,
    linkLabel: t.link,
  };
}
