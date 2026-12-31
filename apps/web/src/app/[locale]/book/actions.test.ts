import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Offer } from '@travelapp/core/booking';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

/**
 * Duffel checkout: the "I have or will get the transit visa" tick is re-checked on the server
 * with the real transit engine and published rules (a crafted post cannot skip it).
 */
const state = vi.hoisted(() => ({ offer: null as unknown, createOrder: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => null, getRedis: () => null }));
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));
vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: async () => ({ id: 'u-transit-ack', passports: [{ countryCode: 'ZW' }] }),
}));
vi.mock('@travelapp/core/booking', async () => {
  const actual =
    await vi.importActual<typeof import('@travelapp/core/booking')>('@travelapp/core/booking');
  return {
    ...actual,
    createBookingProvider: () => ({
      name: 'mock',
      testMode: true,
      getOffer: async () => state.offer,
      createOrder: state.createOrder,
    }),
  };
});

const seg = (from: string, to: string, departAt: string, arriveAt: string) => ({
  from,
  to,
  departAt,
  arriveAt,
  carrier: 'ZZ',
  flightNumber: 'ZZ1',
});
const offer = (via: string): Offer => ({
  id: 'off_transit',
  provider: 'mock',
  totalCents: 50000,
  currency: 'EUR',
  airline: 'ZZ',
  slices: [
    {
      durationMinutes: 900,
      segments: [
        seg('GYD', via, '2027-03-01T05:00:00Z', '2027-03-01T09:00:00Z'),
        seg(via, 'JFK', '2027-03-01T11:00:00Z', '2027-03-01T19:00:00Z'),
      ],
    },
  ],
  passengerIds: ['pas_1'],
  expiresAt: '2027-02-01T00:00:00Z',
  checkedBag: false,
  refundable: false,
});

const form = (ack: boolean) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    locale: 'en',
    offerId: 'off_transit',
    'p0.title': 'mr',
    'p0.givenName': 'Test',
    'p0.familyName': 'Transit',
    'p0.bornOn': '1990-01-01',
    'p0.gender': 'm',
    email: 'transit-ack@example.test',
    phone: '+994501234567',
    consent: 'on',
    seenCents: '1',
  }))
    f.set(k, v);
  if (ack) f.set('transitAck', 'on');
  return f;
};

describe.skipIf(!hasDb)('bookAction — transit acknowledgement re-check (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const cleanup = () => db.transitRule.deleteMany({ where: { passportCountryCode: 'ZW' } });
  beforeAll(async () => {
    await cleanup();
    await db.transitRule.create({
      data: {
        passportCountryCode: 'ZW',
        placeKind: 'country',
        countryCode: 'GB',
        scenario: 'airside',
        type: 'airside_visa_required',
        sourceUrl: 'https://www.gov.uk/transit-visa',
        lastVerifiedAt: new Date(),
        verifiedBy: 'transit-ack-test',
      },
    });
  });
  beforeEach(() => {
    delete process.env.TRANSIT_CHECK_ENABLED;
    state.createOrder.mockReset();
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  const run = async (via: string, ack: boolean) => {
    state.offer = offer(via);
    const { bookAction } = await import('./actions');
    return bookAction(null, form(ack));
  };

  it('visa needed and not ticked → transit_ack_required, no order', async () => {
    const r = await run('LHR', false);
    expect(r?.errors).toMatchObject({ transitAck: 'transit_ack_required', _form: 'form' });
    expect(state.createOrder).not.toHaveBeenCalled();
  });

  it('ticked → passes the transit step (stops later at the price check)', async () => {
    const r = await run('LHR', true);
    expect(r?.errors?.transitAck).toBeUndefined();
    expect(r?.errors?._form).toBe('priceChanged');
  });

  it('unknown never blocks; switched off never blocks', async () => {
    expect((await run('DOH', false))?.errors?.transitAck).toBeUndefined();
    process.env.TRANSIT_CHECK_ENABLED = 'false';
    expect((await run('LHR', false))?.errors?.transitAck).toBeUndefined();
  });
});
