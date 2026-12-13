import { createHash } from 'node:crypto';
import { ProviderNotConfiguredError } from '../providers/errors';
import {
  OfferUnavailableError,
  type BookingProvider,
  type Offer,
  type OfferSearch,
  type OrderInput,
  type OrderResult,
} from './types';

// ---------- Mock ----------

const AIRLINES = [
  ['AZAL', 'J2'],
  ['Pegasus', 'PC'],
  ['Wizz Air', 'W6'],
  ['Turkish Airlines', 'TK'],
] as const;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unb64 = <T>(s: string): T | null => {
  try {
    return JSON.parse(Buffer.from(s, 'base64url').toString()) as T;
  } catch {
    return null;
  }
};
const hash = (s: string) => createHash('sha256').update(s).digest().readUInt32BE(0);

/**
 * Deterministic test offers. The offer id carries the search, so an offer can be re-read
 * later without storage. Offers expire 30 minutes after `now`.
 */
export class MockBookingProvider implements BookingProvider {
  readonly name = 'mock';
  readonly testMode = true;
  constructor(private readonly now: () => Date = () => new Date()) {}

  private build(q: OfferSearch, i: number, issuedAt: number): Offer {
    const [airline, code] = AIRLINES[i % AIRLINES.length] ?? AIRLINES[0];
    const hOffer = hash(`${q.origin}${q.destination}${q.departDate}${q.returnDate ?? ''}${i}`);
    const h = hOffer;
    const perPerson = 9_000 + (h % 30_000) + (q.returnDate ? 6_000 : 0);
    const stops = i % 3 === 2 ? 1 : 0;
    const slice = (from: string, to: string, date: string) => {
      const h = hash(`${hOffer}${from}${date}`);
      const dep = new Date(
        `${date}T${String(6 + ((h >>> 3) % 14)).padStart(2, '0')}:${i % 2 ? '35' : '05'}:00Z`,
      );
      const minutes = 150 + (h % 120) + stops * 110;
      const arr = new Date(dep.getTime() + minutes * 60_000);
      const via = 'IST';
      const segments =
        stops === 0
          ? [
              {
                from,
                to,
                departAt: dep.toISOString(),
                arriveAt: arr.toISOString(),
                carrier: code,
                flightNumber: `${code}${100 + (h % 800)}`,
              },
            ]
          : [
              {
                from,
                to: via,
                departAt: dep.toISOString(),
                arriveAt: new Date(dep.getTime() + 100 * 60_000).toISOString(),
                carrier: code,
                flightNumber: `${code}${100 + (h % 800)}`,
              },
              {
                from: via,
                to,
                departAt: new Date(dep.getTime() + 160 * 60_000).toISOString(),
                arriveAt: arr.toISOString(),
                carrier: code,
                flightNumber: `${code}${900 - (h % 700)}`,
              },
            ];
      return { segments, durationMinutes: minutes };
    };
    return {
      id: `mock_off_${b64({ q, i, t: issuedAt })}`,
      provider: this.name,
      totalCents: perPerson * q.adults,
      currency: 'USD',
      airline,
      slices: [
        slice(q.origin, q.destination, q.departDate),
        ...(q.returnDate ? [slice(q.destination, q.origin, q.returnDate)] : []),
      ],
      passengerIds: Array.from({ length: q.adults }, (_, n) => `mock_pas_${n}`),
      expiresAt: new Date(issuedAt + 30 * 60_000).toISOString(),
      checkedBag: i % 2 === 1,
      refundable: i === 3,
    };
  }

  async searchOffers(q: OfferSearch): Promise<Offer[]> {
    const t = this.now().getTime();
    return [0, 1, 2, 3].map((i) => this.build(q, i, t));
  }

  async getOffer(id: string): Promise<Offer | null> {
    if (!id.startsWith('mock_off_')) return null;
    const v = unb64<{ q: OfferSearch; i: number; t: number }>(id.slice(9));
    if (!v || typeof v.t !== 'number' || typeof v.i !== 'number') return null;
    const offer = this.build(v.q, v.i, v.t);
    return new Date(offer.expiresAt) > this.now() ? offer : null;
  }

  async createOrder(i: OrderInput): Promise<OrderResult> {
    const fresh = await this.getOffer(i.offer.id);
    if (!fresh) throw new OfferUnavailableError('expired');
    if (fresh.totalCents !== i.offer.totalCents)
      throw new OfferUnavailableError('priceChanged', fresh);
    const h = hash(`${i.offer.id}${i.contact.email}${this.now().getTime()}`);
    const ref = h.toString(36).toUpperCase().padStart(6, 'X').slice(-6);
    return {
      orderId: `mock_ord_${h}`,
      bookingReference: ref,
      totalCents: fresh.totalCents,
      currency: fresh.currency,
    };
  }
}

// ---------- Duffel ----------

type Fetch = typeof fetch;
const DUFFEL_API = 'https://api.duffel.com';

interface DuffelSegment {
  origin: { iata_code: string };
  destination: { iata_code: string };
  departing_at: string;
  arriving_at: string;
  marketing_carrier: { iata_code: string };
  marketing_carrier_flight_number: string;
}
interface DuffelOffer {
  id: string;
  total_amount: string;
  total_currency: string;
  expires_at: string;
  owner: { name: string };
  slices: { duration: string | null; segments: DuffelSegment[] }[];
  passengers: { id: string; baggages?: { type: string; quantity: number }[] }[];
  conditions?: { refund_before_departure?: { allowed: boolean } | null };
}

/** ISO 8601 duration (PT2H35M, P1DT3H) to minutes. */
export function isoDurationMinutes(d: string | null): number {
  if (!d) return 0;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(d);
  if (!m) return 0;
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** "123.45" in any currency to minor units (2 decimals). */
export function amountToCents(a: string) {
  return Math.round(Number(a) * 100);
}

const centsToAmount = (c: number) => (c / 100).toFixed(2);

export function mapDuffelOffer(o: DuffelOffer): Offer {
  return {
    id: o.id,
    provider: 'duffel',
    totalCents: amountToCents(o.total_amount),
    currency: o.total_currency,
    airline: o.owner.name,
    slices: o.slices.map((s) => ({
      durationMinutes: isoDurationMinutes(s.duration),
      segments: s.segments.map((g) => ({
        from: g.origin.iata_code,
        to: g.destination.iata_code,
        departAt: g.departing_at,
        arriveAt: g.arriving_at,
        carrier: g.marketing_carrier.iata_code,
        flightNumber: `${g.marketing_carrier.iata_code}${g.marketing_carrier_flight_number}`,
      })),
    })),
    passengerIds: o.passengers.map((p) => p.id),
    expiresAt: o.expires_at,
    checkedBag: o.passengers.every((p) =>
      (p.baggages ?? []).some((b) => b.type === 'checked' && b.quantity > 0),
    ),
    refundable: !!o.conditions?.refund_before_departure?.allowed,
  };
}

/**
 * Duffel Flights API (v2). Test tokens only: a live order is paid from the business's Duffel
 * balance, and there is no step yet that charges the traveller.
 */
export class DuffelBookingProvider implements BookingProvider {
  readonly name = 'duffel';
  readonly testMode = true;
  constructor(
    private readonly token: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {
    if (!token.startsWith('duffel_test_'))
      throw new Error('Only Duffel test tokens are allowed until traveller payment is added');
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${DUFFEL_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Duffel-Version': 'v2',
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify({ data: body }) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: T;
      errors?: { code?: string; message?: string }[];
    };
    if (!res.ok || !json.data) {
      const e = json.errors?.[0];
      const err = new Error(
        `Duffel ${method} ${path} failed (${res.status}): ${e?.message ?? 'error'}`,
      );
      (err as Error & { code?: string; status?: number }).code = e?.code;
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }
    return json.data;
  }

  async searchOffers(q: OfferSearch): Promise<Offer[]> {
    const slices = [
      { origin: q.origin, destination: q.destination, departure_date: q.departDate },
      ...(q.returnDate
        ? [{ origin: q.destination, destination: q.origin, departure_date: q.returnDate }]
        : []),
    ];
    const r = await this.call<{ offers: DuffelOffer[] }>(
      'POST',
      '/air/offer_requests?return_offers=true&supplier_timeout=20000',
      {
        slices,
        passengers: Array.from({ length: q.adults }, () => ({ type: 'adult' })),
        cabin_class: 'economy',
      },
    );
    return r.offers.slice(0, 30).map(mapDuffelOffer);
  }

  async getOffer(id: string): Promise<Offer | null> {
    try {
      return mapDuffelOffer(
        await this.call<DuffelOffer>('GET', `/air/offers/${encodeURIComponent(id)}`),
      );
    } catch (e) {
      if ((e as { status?: number }).status === 404 || (e as { status?: number }).status === 422)
        return null;
      throw e;
    }
  }

  async createOrder(i: OrderInput): Promise<OrderResult> {
    const fresh = await this.getOffer(i.offer.id);
    if (!fresh || new Date(fresh.expiresAt) <= new Date())
      throw new OfferUnavailableError('expired');
    if (fresh.totalCents !== i.offer.totalCents || fresh.currency !== i.offer.currency)
      throw new OfferUnavailableError('priceChanged', fresh);
    const order = await this.call<{
      id: string;
      booking_reference: string;
      total_amount: string;
      total_currency: string;
    }>('POST', '/air/orders', {
      type: 'instant',
      selected_offers: [fresh.id],
      payments: [
        { type: 'balance', amount: centsToAmount(fresh.totalCents), currency: fresh.currency },
      ],
      passengers: i.passengers.map((p, n) => ({
        id: fresh.passengerIds[n],
        title: p.title,
        given_name: p.givenName,
        family_name: p.familyName,
        born_on: p.bornOn,
        gender: p.gender,
        email: i.contact.email,
        phone_number: i.contact.phone,
      })),
    });
    return {
      orderId: order.id,
      bookingReference: order.booking_reference,
      totalCents: amountToCents(order.total_amount),
      currency: order.total_currency,
    };
  }
}

// ---------- Factory ----------

export function createBookingProvider(
  env: Record<string, string | undefined> = process.env,
): BookingProvider | null {
  switch (env.BOOKING_PROVIDER ?? 'mock') {
    case 'off':
      return null;
    case 'duffel':
      if (!env.DUFFEL_ACCESS_TOKEN)
        throw new ProviderNotConfiguredError('Duffel', 'DUFFEL_ACCESS_TOKEN');
      return new DuffelBookingProvider(env.DUFFEL_ACCESS_TOKEN);
    default:
      if (env.NODE_ENV === 'production' && env.ALLOW_MOCK_BOOKING !== '1') return null;
      return new MockBookingProvider();
  }
}
