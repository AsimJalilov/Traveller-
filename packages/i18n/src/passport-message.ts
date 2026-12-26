import { format, formatDate, plural } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/** Long local date of a calendar day ("15 avqust 2027"); days are not shifted by time zones. */
export const passportDay = (locale: Locale, day: string) =>
  formatDate(locale, new Date(`${day}T12:00:00Z`), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export interface PassportExpiryMessageInput {
  step: '9' | '6' | '3';
  /** YYYY-MM-DD */
  expiresOn: string;
  /** Verified-rule countries the passport is already not enough for. */
  blockedCount: number;
  /** Upcoming trips that fail (at most 3 are listed). */
  trips: readonly { countryName: string; startDate: string }[];
  /** Absolute link to /{locale}/passport. */
  url: string;
  /** The Schengen rules are admin-verified: the 3-month text may name Schengen. */
  schengenVerified: boolean;
}

/**
 * Passport expiry reminder (9 / 6 / 3 months). Only the expiry date, counts and trip countries
 * go into the message: never a passport number or other personal data.
 */
export function buildPassportExpiryMessage(locale: Locale, i: PassportExpiryMessageInput) {
  const t = getMessages(locale).passportValidity.msg;
  const date = passportDay(locale, i.expiresOn);
  const body =
    i.step === '9' ? t.m9 : i.step === '6' ? t.m6 : i.schengenVerified ? t.m3 : t.m3Plain;
  const lines = [format(body, { date })];
  if (i.blockedCount > 0) lines.push(plural(locale, t.blocked, i.blockedCount));
  for (const trip of i.trips.slice(0, 3))
    lines.push(
      format(t.trip, { country: trip.countryName, date: passportDay(locale, trip.startDate) }),
    );
  return {
    subject: `${t.title} · ${date}`,
    text: lines.join('\n'),
    url: i.url,
    linkLabel: t.cta,
  };
}
