import { z } from 'zod';

export interface OfferSearch {
  origin: string;
  destination: string;
  departDate: string;
  /** Omit for one way. */
  returnDate?: string;
  adults: number;
}

export interface Segment {
  from: string;
  to: string;
  departAt: string;
  arriveAt: string;
  carrier: string;
  flightNumber: string;
  /** Terminals when the provider gives them (transit: same-terminal conditions). */
  fromTerminal?: string;
  toTerminal?: string;
  /** Operating carrier (IATA) when it differs from the marketing one (codeshare). */
  operatingCarrier?: string;
  /** Technical stops (airport codes) without a change of plane. */
  stops?: string[];
}

export interface OfferSlice {
  segments: Segment[];
  durationMinutes: number;
}

export interface Offer {
  id: string;
  provider: string;
  totalCents: number;
  currency: string;
  airline: string;
  slices: OfferSlice[];
  /** Provider passenger ids, in order (Duffel needs them at booking). */
  passengerIds: string[];
  expiresAt: string;
  /** Whether a checked bag is included for each passenger. */
  checkedBag: boolean;
  refundable: boolean;
}

export const passengerSchema = z.object({
  title: z.enum(['mr', 'ms', 'mrs'], 'title'),
  givenName: z
    .string()
    .trim()
    .min(1, 'givenName')
    .max(60, 'givenName')
    .regex(/^[A-Za-z][A-Za-z' -]*$/, 'latin'),
  familyName: z
    .string()
    .trim()
    .min(1, 'familyName')
    .max(60, 'familyName')
    .regex(/^[A-Za-z][A-Za-z' -]*$/, 'latin'),
  bornOn: z.iso.date('bornOn'),
  gender: z.enum(['m', 'f'], 'gender'),
});
export type PassengerInput = z.output<typeof passengerSchema>;

export const contactSchema = z.object({
  email: z.email('email').max(200),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'phone'),
});
export type ContactInput = z.output<typeof contactSchema>;

export interface OrderInput {
  offer: Offer;
  passengers: PassengerInput[];
  contact: ContactInput;
}

export interface OrderResult {
  orderId: string;
  bookingReference: string;
  totalCents: number;
  currency: string;
}

/** Thrown when the offer is gone or its price changed: the user must review again. */
export class OfferUnavailableError extends Error {
  constructor(
    readonly reason: 'expired' | 'priceChanged',
    readonly offer?: Offer,
  ) {
    super(`Offer unavailable: ${reason}`);
    this.name = 'OfferUnavailableError';
  }
}

export interface BookingProvider {
  readonly name: string;
  /** True for test bookings: no ticket is issued and no money moves. */
  readonly testMode: boolean;
  searchOffers(q: OfferSearch): Promise<Offer[]>;
  /** Fresh price for an offer, or null when it can't be booked any more. */
  getOffer(id: string): Promise<Offer | null>;
  createOrder(input: OrderInput): Promise<OrderResult>;
}

/** Passengers must be adults (18+) on the departure date, the only fare type offered. */
export function isAdultOn(bornOn: string, onDate: string) {
  const b = new Date(`${bornOn}T00:00:00Z`);
  const d = new Date(`${onDate}T00:00:00Z`);
  const eighteen = new Date(Date.UTC(b.getUTCFullYear() + 18, b.getUTCMonth(), b.getUTCDate()));
  return eighteen.getTime() <= d.getTime() && b.getUTCFullYear() > 1900;
}

/** Offers sorted for display: cheapest first, then shortest. */
export function sortOffers(offers: Offer[]) {
  const dur = (o: Offer) => o.slices.reduce((s, x) => s + x.durationMinutes, 0);
  return [...offers].sort((a, b) => a.totalCents - b.totalCents || dur(a) - dur(b));
}

const iata = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'search');

/** Search form; dates must be in the future and the return after departure. */
export const offerSearchSchema = z
  .object({
    origin: iata,
    destination: iata,
    departDate: z.iso.date('search'),
    returnDate: z.iso
      .date('search')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    adults: z.coerce.number().int().min(1, 'search').max(6, 'search'),
  })
  .refine((v) => v.origin !== v.destination, { message: 'search', path: ['destination'] })
  .refine((v) => !v.returnDate || v.returnDate >= v.departDate, {
    message: 'search',
    path: ['returnDate'],
  });

export function searchDatesOk(q: Pick<OfferSearch, 'departDate'>, today: string) {
  const max = new Date(`${today}T00:00:00Z`);
  max.setUTCFullYear(max.getUTCFullYear() + 1);
  return q.departDate > today && q.departDate <= max.toISOString().slice(0, 10);
}
