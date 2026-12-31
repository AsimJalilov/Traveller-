import { signedMoney } from './alert-message';
import {
  buildBuyAdviceMessage,
  buyAdviceLine,
  type AdviceReasonLike,
  type AdviceStateLike,
} from './buy-advice';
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
  /** Tranzit: a connection needs a visa / ETA (airport code + passport country name only). */
  | { kind: 'transit'; countryName: string; airport: string; passportName: string; url: string }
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
      /** "When to buy" advice at this check: adds one line (or the one-time buy message). */
      advice?: {
        state: AdviceStateLike;
        reasons: readonly AdviceReasonLike[];
        /** The advice just turned to buy and the user asked to be told: the buy wording. */
        buyNow?: boolean;
      } | null;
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
    case 'transit': {
      const n = getMessages(locale).transit.notify;
      return {
        subject: format(n.subject, { airport: i.airport }),
        text: format(n.text, { airport: i.airport, passport: i.passportName }),
        url: i.url,
        linkLabel: n.link,
      };
    }
    case 'price': {
      const m = priceMessage(locale, i);
      const reason = i.advice?.reasons[0];
      if (!i.advice || !reason) return m;
      const extra =
        i.advice.buyNow && i.advice.state === 'buy'
          ? buildBuyAdviceMessage(locale, { ...i, reason }).text
          : buyAdviceLine(locale, i.advice);
      return { ...m, text: `${m.text}\n\n${extra}` };
    }
  }
}

function priceMessage(locale: Locale, i: Extract<TripMessageInput, { kind: 'price' }>) {
  const t = getMessages(locale).trips.notify;
  const done = (subject: string, text: string) => ({
    subject,
    text,
    url: i.url,
    linkLabel: t.link,
  });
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
  if (i.direction === 'same') return done(format(t.priceSame, vars), `${t.priceUnchanged} ${tail}`);
  const change = signedMoney(locale, i.priceCents - i.previousCents, i.currency);
  return done(
    format(i.direction === 'up' ? t.priceUp : t.priceDown, vars),
    `${format(t.priceChange, { change, percent: i.percent })} ${tail}`,
  );
}
