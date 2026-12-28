import { format, formatDate } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

const utc = (day: string) => new Date(`${day}T12:00:00Z`);

/** "20–24 mart", "30 dekabr – 2 yanvar" (calendar days, never shifted by time zones). */
export function holidayRange(locale: Locale, start: string, end: string): string {
  const f = new Intl.DateTimeFormat([locale, 'az', 'en'], {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    ...(start.slice(0, 4) !== end.slice(0, 4) ? { year: 'numeric' as const } : {}),
  });
  if (start === end) return f.format(utc(start));
  return typeof f.formatRange === 'function'
    ? f.formatRange(utc(start), utc(end))
    : `${f.format(utc(start))} – ${f.format(utc(end))}`;
}

/** "20 mart, cümə axşamı" — full day for screen readers and lists. */
export function holidayDayLong(locale: Locale, day: string): string {
  return formatDate(locale, utc(day), {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
    timeZone: 'UTC',
  });
}

export const holidayName = (
  locale: Locale,
  names: { az: string; en: string; ru: string; tr: string },
) => names[locale] || names.az;

export interface HolidayReminderMessageInput {
  step: '8' | '6' | 'late' | 'changed';
  names: { az: string; en: string; ru: string; tr: string };
  restStart: string;
  restEnd: string;
  /** Up to 3 cheapest trips, already formatted (country, visa word, amount). */
  deals: readonly { country: string; visa: string; amount: string }[];
  /** Absolute link to /{locale}/holidays/{id}. */
  url: string;
}

/**
 * Holiday reminder (8 / 6 weeks, just announced, dates changed): holiday name, rest-span dates,
 * up to 3 trip totals with their visa word, and the link. No personal data.
 */
export function buildHolidayReminderMessage(locale: Locale, i: HolidayReminderMessageInput) {
  const t = getMessages(locale).holidays.msg;
  const name = holidayName(locale, i.names);
  const range = holidayRange(locale, i.restStart, i.restEnd);
  const deals =
    i.step === 'changed'
      ? ''
      : i.deals
          .slice(0, 3)
          .map((d) => format(t.dealLine, d))
          .join('; ');
  const body = { '8': t.reminder8, '6': t.reminder6, late: t.late, changed: t.changed }[i.step];
  const text = format(body, { name, range, deals: deals ? `${deals}.` : '', link: i.url })
    .replace(/\s{2,}/g, ' ')
    .trim();
  return {
    subject: format(t.subject, { name, range }),
    text,
    url: i.url,
    linkLabel: t.cta,
  };
}
