import type { ContactInput, Offer, OrderResult, PassengerInput } from '@travelapp/core/booking';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

/** Stores a confirmed order. Personal data is encrypted before it reaches the database. */
export function saveBooking(
  db: Db,
  userId: string,
  i: {
    provider: string;
    testMode: boolean;
    offer: Offer;
    order: OrderResult;
    passengers: PassengerInput[];
    contact: ContactInput;
  },
) {
  const c = fieldCipher();
  const first = i.offer.slices[0]?.segments;
  const last = i.offer.slices.length > 1 ? i.offer.slices.at(-1)?.segments : undefined;
  return db.booking.create({
    data: {
      userId,
      provider: i.provider,
      orderId: i.order.orderId,
      testMode: i.testMode,
      bookingRef: c.encrypt(i.order.bookingReference),
      totalCents: i.order.totalCents,
      currency: i.order.currency,
      airline: i.offer.airline,
      origin: first?.[0]?.from ?? '',
      destination: first?.at(-1)?.to ?? '',
      departAt: new Date(first?.[0]?.departAt ?? Date.now()),
      returnAt: last?.[0] ? new Date(last[0].departAt) : null,
      itinerary: i.offer.slices as unknown as Prisma.InputJsonValue,
      passengers: c.encrypt(JSON.stringify(i.passengers)),
      contactEmail: c.encrypt(i.contact.email),
      contactPhone: c.encrypt(i.contact.phone),
    },
  });
}

export function listBookings(db: Db, userId: string) {
  return db.booking.findMany({
    where: { userId },
    orderBy: { departAt: 'desc' },
    select: {
      id: true,
      testMode: true,
      airline: true,
      origin: true,
      destination: true,
      departAt: true,
      returnAt: true,
      totalCents: true,
      currency: true,
    },
  });
}

/** One booking with personal data decrypted, only for its owner. */
export async function getBooking(db: Db, userId: string, id: string) {
  const b = await db.booking.findFirst({ where: { id, userId } });
  if (!b) return null;
  const c = fieldCipher();
  return {
    ...b,
    bookingRef: c.decrypt(b.bookingRef),
    passengers: JSON.parse(c.decrypt(b.passengers)) as PassengerInput[],
    contactEmail: c.decrypt(b.contactEmail),
    contactPhone: c.decrypt(b.contactPhone),
    itinerary: b.itinerary as unknown as Offer['slices'],
  };
}
