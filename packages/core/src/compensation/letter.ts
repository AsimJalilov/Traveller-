import { createHash } from 'node:crypto';
import type { Disruption, Reason, Regime } from './engine';

/** Everything a claim letter may say. The writer must not add facts beyond these. */
export interface ClaimLetterFacts {
  regime: Regime;
  flightNumber: string;
  flightDate: string; // YYYY-MM-DD
  from: string;
  to: string;
  disruption: Disruption;
  reason: Reason;
  delayMinutes: number | null;
  noticeDays: number | null;
  distanceKm: number;
  amount: number;
  currency: 'EUR' | 'GBP';
  passengerName: string;
  bookingRef: string;
}

export interface ClaimLetterWriter {
  readonly name: string;
  write(f: ClaimLetterFacts): Promise<string>;
}

const LAW: Record<Regime, { title: string; articles: string }> = {
  EU261: {
    title: 'Regulation (EC) No 261/2004',
    articles:
      'Articles 5, 6 and 7, as interpreted by the CJEU in joined cases C-402/07 and C-432/07 (Sturgeon)',
  },
  UK261: {
    title: 'Regulation (EC) No 261/2004 as retained in UK law (UK261)',
    articles: 'Articles 5, 6 and 7',
  },
  TR_SHY: {
    title: 'the Turkish Air Passenger Rights Regulation (SHY-YOLCU)',
    articles: 'the provisions on cancellation and denied boarding',
  },
};

const EVENT: Record<Disruption, (f: ClaimLetterFacts) => string> = {
  delay: (f) =>
    `arrived at the final destination ${Math.floor((f.delayMinutes ?? 0) / 60)} h ${(f.delayMinutes ?? 0) % 60} min late`,
  cancellation: (f) =>
    `was cancelled${f.noticeDays !== null ? ` with ${f.noticeDays} day(s) notice` : ''}`,
  denied_boarding: () => 'did not carry me: I was denied boarding against my will',
};

export function money(amount: number, currency: string) {
  return `${currency === 'GBP' ? '£' : '€'}${amount}`;
}

/** Deterministic letter (English, the working language of airline claims desks). */
export class TemplateLetterWriter implements ClaimLetterWriter {
  readonly name = 'template';

  async write(f: ClaimLetterFacts): Promise<string> {
    const law = LAW[f.regime];
    return [
      `Subject: Compensation claim – flight ${f.flightNumber} on ${f.flightDate} (booking ${f.bookingRef})`,
      '',
      'Dear Sir or Madam,',
      '',
      `I, ${f.passengerName}, was booked on flight ${f.flightNumber} from ${f.from} to ${f.to} on ${f.flightDate} (booking reference ${f.bookingRef}). The flight ${EVENT[f.disruption](f)}.`,
      '',
      `Under ${law.title}, ${law.articles}, passengers are entitled to compensation of ${money(f.amount, f.currency)} for a flight of ${f.distanceKm} km in these circumstances, unless the operating carrier proves that the disruption was caused by extraordinary circumstances which could not have been avoided even if all reasonable measures had been taken.`,
      '',
      `I therefore request payment of ${money(f.amount, f.currency)} within 14 days. If you consider that extraordinary circumstances apply, please provide evidence of them.`,
      '',
      'This claim is submitted on my behalf by TravelApp under the attached authorisation. Please send all correspondence and the payment to TravelApp using the contact details in this message.',
      '',
      'Yours faithfully,',
      f.passengerName,
    ].join('\n');
  }
}

/** The facts a generated letter must repeat verbatim; otherwise it is rejected. */
export function letterMentionsFacts(letter: string, f: ClaimLetterFacts): boolean {
  return [f.flightNumber, f.bookingRef, f.flightDate, money(f.amount, f.currency)].every((x) =>
    letter.includes(x),
  );
}

/** Tamper-evident fingerprint of what the user signed. */
export function signatureHash(parts: {
  letter: string;
  authorization: string;
  name: string;
  signedAt: Date;
}): string {
  return createHash('sha256')
    .update(
      [parts.letter, parts.authorization, parts.name, parts.signedAt.toISOString()].join(
        '\n\u0000\n',
      ),
    )
    .digest('hex');
}

/** Authorisation the passenger signs (English is the binding text sent to the airline). */
export function authorizationText(
  f: Pick<ClaimLetterFacts, 'passengerName' | 'flightNumber' | 'flightDate'>,
  feePercent: number,
) {
  return [
    `I, ${f.passengerName}, authorise TravelApp to claim, on my behalf, the compensation due to me for flight ${f.flightNumber} on ${f.flightDate}, to correspond with the airline and the competent authorities, and to receive the payment.`,
    `TravelApp will transfer the amount received to me after deducting a success fee of ${feePercent}%. If nothing is received, I owe nothing.`,
    'I confirm that the information I provided is true and that I have not claimed this compensation elsewhere.',
  ].join('\n');
}
