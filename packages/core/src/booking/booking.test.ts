import { describe, expect, it } from 'vitest';
import {
  DuffelBookingProvider,
  MockBookingProvider,
  OfferUnavailableError,
  amountToCents,
  contactSchema,
  createBookingProvider,
  isAdultOn,
  isoDurationMinutes,
  mapDuffelOffer,
  passengerSchema,
  sortOffers,
} from './index';

const now = new Date('2026-12-13T10:00:00Z');
const q = {
  origin: 'GYD',
  destination: 'TBS',
  departDate: '2027-02-01',
  returnDate: '2027-02-06',
  adults: 2,
};
const pax = {
  title: 'mr' as const,
  givenName: 'Anar',
  familyName: 'Aliyev',
  bornOn: '1990-04-02',
  gender: 'm' as const,
};
const contact = { email: 'a@example.com', phone: '+994501234567' };

describe('validation', () => {
  it('needs latin names, a real date and an international phone', () => {
    expect(passengerSchema.safeParse(pax).success).toBe(true);
    expect(passengerSchema.safeParse({ ...pax, givenName: 'Ənar' }).success).toBe(false);
    expect(passengerSchema.safeParse({ ...pax, bornOn: '1990-13-01' }).success).toBe(false);
    expect(contactSchema.safeParse(contact).success).toBe(true);
    expect(contactSchema.safeParse({ ...contact, phone: '0501234567' }).success).toBe(false);
  });
  it('checks adult age on the departure date', () => {
    expect(isAdultOn('2009-02-01', '2027-02-01')).toBe(true);
    expect(isAdultOn('2009-02-02', '2027-02-01')).toBe(false);
  });
});

describe('MockBookingProvider', () => {
  it('returns deterministic offers that can be re-read until they expire', async () => {
    const p = new MockBookingProvider(() => now);
    const offers = await p.searchOffers(q);
    expect(offers).toHaveLength(4);
    expect(offers[0]?.slices).toHaveLength(2);
    expect(offers[0]?.passengerIds).toHaveLength(2);
    expect(await p.getOffer(offers[0]?.id ?? '')).toEqual(offers[0]);
    const later = new MockBookingProvider(() => new Date(now.getTime() + 31 * 60_000));
    expect(await later.getOffer(offers[0]?.id ?? '')).toBeNull();
    expect(await p.getOffer('mock_off_garbage')).toBeNull();
  });
  it('books at the reviewed price only', async () => {
    const p = new MockBookingProvider(() => now);
    const [o] = await p.searchOffers(q);
    if (!o) throw new Error('no offer');
    const r = await p.createOrder({ offer: o, passengers: [pax, pax], contact });
    expect(r.bookingReference).toMatch(/^[A-Z0-9]{6}$/);
    expect(r.totalCents).toBe(o.totalCents);
    await expect(
      p.createOrder({
        offer: { ...o, totalCents: o.totalCents - 1 },
        passengers: [pax, pax],
        contact,
      }),
    ).rejects.toBeInstanceOf(OfferUnavailableError);
  });
  it('has transit scenario offers picked by destination', async () => {
    const p = new MockBookingProvider(() => now);
    const via = async (destination: string) =>
      (await p.searchOffers({ ...q, destination, returnDate: undefined }))[1]?.slices[0]
        ?.segments ?? [];
    expect((await via('ORD')).map((s) => s.to)).toEqual(['FRA', 'MUC', 'ORD']);
    expect((await via('BKK')).map((s) => s.to)).toEqual(['IST', 'DOH', 'BKK']);
    const change = await via('BOS');
    expect([change[0]?.to, change[1]?.from]).toEqual(['LHR', 'LGW']);
    const night = await via('KUL');
    // Lands 00:00 and leaves 05:30 Dubai time (UTC+4).
    expect(night[0]?.arriveAt.slice(11, 16)).toBe('20:00');
    expect(night[1]?.departAt.slice(11, 16)).toBe('01:30');
    expect((await via('CDG'))[1]?.operatingCarrier).toBe('TK');
    const term = await via('SYD');
    expect([term[0]?.toTerminal, term[1]?.fromTerminal]).toEqual(['1', '3']);
    // The first offer stays direct.
    expect(
      (await p.searchOffers({ ...q, destination: 'ORD' }))[0]?.slices[0]?.segments,
    ).toHaveLength(1);
  });
  it('sorts cheapest first', async () => {
    const offers = sortOffers(await new MockBookingProvider(() => now).searchOffers(q));
    for (let i = 1; i < offers.length; i++)
      expect(offers[i]?.totalCents ?? 0).toBeGreaterThanOrEqual(offers[i - 1]?.totalCents ?? 0);
  });
});

describe('Duffel mapping and adapter', () => {
  const duffelOffer = {
    id: 'off_1',
    total_amount: '245.30',
    total_currency: 'EUR',
    expires_at: '2027-01-01T00:00:00Z',
    owner: { name: 'Duffel Airways' },
    slices: [
      {
        duration: 'PT2H35M',
        segments: [
          {
            origin: { iata_code: 'GYD' },
            destination: { iata_code: 'TBS' },
            departing_at: '2027-02-01T08:00:00',
            arriving_at: '2027-02-01T09:35:00',
            marketing_carrier: { iata_code: 'ZZ' },
            marketing_carrier_flight_number: '123',
          },
        ],
      },
    ],
    passengers: [{ id: 'pas_1', baggages: [{ type: 'checked', quantity: 1 }] }],
    conditions: { refund_before_departure: { allowed: false } },
  };

  it('maps amounts and durations', () => {
    expect(amountToCents('245.30')).toBe(24530);
    expect(amountToCents('10')).toBe(1000);
    expect(isoDurationMinutes('P1DT2H5M')).toBe(1565);
    const o = mapDuffelOffer(duffelOffer);
    expect(o).toMatchObject({
      totalCents: 24530,
      currency: 'EUR',
      airline: 'Duffel Airways',
      checkedBag: true,
      refundable: false,
    });
    expect(o.slices[0]?.segments[0]?.flightNumber).toBe('ZZ123');
    expect(o.slices[0]?.segments[0]).not.toHaveProperty('operatingCarrier');
  });

  it('maps terminals, the operating carrier and technical stops (transit check)', () => {
    const seg = duffelOffer.slices[0]?.segments[0];
    if (!seg) throw new Error('fixture');
    const o = mapDuffelOffer({
      ...duffelOffer,
      slices: [
        {
          duration: 'PT4H',
          segments: [
            {
              ...seg,
              origin_terminal: '1',
              destination_terminal: '3',
              operating_carrier: { iata_code: 'TK' },
              stops: [{ airport: { iata_code: 'ANC' } }],
            },
          ],
        },
      ],
    });
    expect(o.slices[0]?.segments[0]).toMatchObject({
      fromTerminal: '1',
      toTerminal: '3',
      operatingCarrier: 'TK',
      stops: ['ANC'],
    });
  });

  it('refuses live tokens', () => {
    expect(() => new DuffelBookingProvider('duffel_live_x')).toThrow(/test tokens/);
    expect(() => createBookingProvider({ BOOKING_PROVIDER: 'duffel' })).toThrow(
      /DUFFEL_ACCESS_TOKEN/,
    );
    expect(createBookingProvider({ NODE_ENV: 'production' })).toBeNull();
    expect(createBookingProvider({ BOOKING_PROVIDER: 'off' })).toBeNull();
  });

  it('re-prices before ordering and sends passengers with provider ids', async () => {
    const calls: { url: string; body?: unknown }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      expect((init.headers as Record<string, string>)['Duffel-Version']).toBe('v2');
      if (url.includes('/air/offers/'))
        return new Response(
          JSON.stringify({ data: { ...duffelOffer, expires_at: '2999-01-01T00:00:00Z' } }),
        );
      return new Response(
        JSON.stringify({
          data: {
            id: 'ord_1',
            booking_reference: 'ABC123',
            total_amount: '245.30',
            total_currency: 'EUR',
          },
        }),
      );
    }) as unknown as typeof fetch;
    const p = new DuffelBookingProvider('duffel_test_x', fake);
    const offer = mapDuffelOffer(duffelOffer);
    const r = await p.createOrder({ offer, passengers: [pax], contact });
    expect(r).toEqual({
      orderId: 'ord_1',
      bookingReference: 'ABC123',
      totalCents: 24530,
      currency: 'EUR',
    });
    const body = calls[1]?.body as {
      data: { passengers: { id: string; given_name: string }[]; payments: { amount: string }[] };
    };
    expect(body.data.passengers[0]).toMatchObject({ id: 'pas_1', given_name: 'Anar' });
    expect(body.data.payments[0]?.amount).toBe('245.30');
    await expect(
      p.createOrder({ offer: { ...offer, totalCents: 20000 }, passengers: [pax], contact }),
    ).rejects.toMatchObject({ reason: 'priceChanged' });
  });

  it('treats a missing offer as unavailable', async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ errors: [{ message: 'not found' }] }), {
        status: 404,
      })) as unknown as typeof fetch;
    expect(await new DuffelBookingProvider('duffel_test_x', fake).getOffer('off_x')).toBeNull();
  });
});

describe('offerSearchSchema', () => {
  it('validates codes, dates and travellers', async () => {
    const { offerSearchSchema, searchDatesOk } = await import('./index');
    const ok = offerSearchSchema.safeParse({
      origin: 'gyd',
      destination: 'ist',
      departDate: '2027-02-01',
      returnDate: '',
      adults: '2',
    });
    expect(ok.success && ok.data).toMatchObject({
      origin: 'GYD',
      returnDate: undefined,
      adults: 2,
    });
    expect(
      offerSearchSchema.safeParse({
        origin: 'GYD',
        destination: 'GYD',
        departDate: '2027-02-01',
        adults: 1,
      }).success,
    ).toBe(false);
    expect(
      offerSearchSchema.safeParse({
        origin: 'GYD',
        destination: 'IST',
        departDate: '2027-02-05',
        returnDate: '2027-02-01',
        adults: 1,
      }).success,
    ).toBe(false);
    expect(
      offerSearchSchema.safeParse({
        origin: 'GYD',
        destination: 'IST',
        departDate: '2027-02-05',
        adults: 9,
      }).success,
    ).toBe(false);
    expect(searchDatesOk({ departDate: '2026-12-14' }, '2026-12-13')).toBe(true);
    expect(searchDatesOk({ departDate: '2026-12-13' }, '2026-12-13')).toBe(false);
    expect(searchDatesOk({ departDate: '2027-12-14' }, '2026-12-13')).toBe(false);
  });
});
