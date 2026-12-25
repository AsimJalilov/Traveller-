import { signedMoney } from './alert-message';
import { format, formatMoney, plural } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/**
 * Trip reminder notifications (Səfərlərim). Only the destination, days, counts and prices go into
 * a message: never notes or other personal data. Every message links to the trip page.
 */
export type TripMessageInput =
  | { kind: 'departure'; countryName: string; daysLeft: number; url: string }
  | {
      kind: 'checklist';
      countryName: string;
      daysLeft: number;
      missingRequired: number;
      url: string;
    }
  | { kind: 'hotel'; countryName: string; daysLeft: number; url: string }
  | {
      kind: 'price';
      origin: string;
      destination: string;
      /** Localized destination name, if known (falls back to the IATA code). */
      destinationName?: string | null;
      /** Amounts already in `currency` (the user's display currency). */
      priceCents: number;
      previousCents: number | null;
      currency: string;
      /** Direction and percent, computed on the stored prices (see `priceMove`). */
      direction: 'first' | 'up' | 'down' | 'same';
      percent: number;
      everyDays: number;
      url: string;
    };

export function buildTripReminderMessage(locale: Locale, i: TripMessageInput) {
  const t = getMessages(locale).trips.notify;
  const done = (subject: string, text: string) => ({
    subject,
    text,
    url: i.url,
    linkLabel: t.link,
  });
  const country = i.kind === 'price' ? '' : i.countryName;
  switch (i.kind) {
    case 'departure':
      return done(
        i.daysLeft === 1
          ? format(t.departureTomorrow, { country })
          : plural(locale, t.departure, i.daysLeft, { country }),
        t.departureText,
      );
    case 'checklist':
      return done(
        plural(locale, t.checklist, i.missingRequired, { country }),
        plural(locale, t.daysLeft, i.daysLeft),
      );
    case 'hotel':
      return done(format(t.hotel, { country }), plural(locale, t.daysLeft, i.daysLeft));
    case 'price': {
      const to = i.destinationName ? `${i.destinationName} (${i.destination})` : i.destination;
      const route = format(getMessages(locale).alerts.list.route, {
        origin: i.origin,
        destination: to,
      });
      const price = formatMoney(locale, i.priceCents, i.currency);
      const vars = { route, price, percent: i.percent };
      const tail = `${t.pricePerPerson} ${t.priceNotBought}`;
      if (i.direction === 'first' || i.previousCents === null)
        return done(
          format(t.priceFirst, vars),
          `${t.pricePerPerson} ${plural(locale, t.priceEvery, i.everyDays)} ${t.priceNotBought}`,
        );
      if (i.direction === 'same')
        return done(format(t.priceSame, vars), `${t.priceUnchanged} ${tail}`);
      const change = signedMoney(locale, i.priceCents - i.previousCents, i.currency);
      return done(
        format(i.direction === 'up' ? t.priceUp : t.priceDown, vars),
        `${format(t.priceChange, { change, percent: i.percent })} ${tail}`,
      );
    }
  }
}
