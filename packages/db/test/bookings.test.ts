import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MockBookingProvider } from '@travelapp/core/booking';
import { bookingRepo, createPrismaClient, exportUserData } from '../src/index';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('booking repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `book-${Date.now()}`;
  let userId = '';
  let otherId = '';
  beforeAll(async () => {
    userId = (await db.user.create({ data: { email: `${tag}@example.test` } })).id;
    otherId = (await db.user.create({ data: { email: `${tag}-o@example.test` } })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
    await db.$disconnect();
  });

  it('stores personal data encrypted and shows it only to the owner', async () => {
    const p = new MockBookingProvider();
    const [offer] = await p.searchOffers({
      origin: 'GYD',
      destination: 'IST',
      departDate: '2027-03-01',
      returnDate: '2027-03-05',
      adults: 1,
    });
    if (!offer) throw new Error('no offer');
    const passengers = [
      {
        title: 'ms' as const,
        givenName: 'Leyla',
        familyName: 'Mammadova',
        bornOn: '1992-05-01',
        gender: 'f' as const,
      },
    ];
    const contact = { email: 'leyla@example.test', phone: '+994551112233' };
    const order = await p.createOrder({ offer, passengers, contact });
    const b = await bookingRepo.saveBooking(db, userId, {
      provider: 'mock',
      testMode: true,
      offer,
      order,
      passengers,
      contact,
    });

    const raw = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
    for (const v of [raw.passengers, raw.contactEmail, raw.contactPhone, raw.bookingRef]) {
      expect(v).not.toContain('Leyla');
      expect(v).not.toContain('leyla@');
      expect(v).not.toContain(order.bookingReference);
    }
    expect(raw).toMatchObject({ origin: 'GYD', destination: 'IST' });
    expect(raw.returnAt).not.toBeNull();

    const mine = await bookingRepo.getBooking(db, userId, b.id);
    expect(mine?.passengers[0]?.givenName).toBe('Leyla');
    expect(mine?.bookingRef).toBe(order.bookingReference);
    expect(await bookingRepo.getBooking(db, otherId, b.id)).toBeNull();
    expect(await bookingRepo.listBookings(db, otherId)).toEqual([]);

    const exp = await exportUserData(db, userId);
    expect(exp?.flightBookings[0]?.bookingReference).toBe(order.bookingReference);
  });
});
