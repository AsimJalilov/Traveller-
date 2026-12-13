import { staleCutoff, type AirlineContactInput } from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

export function listAirlineContacts(db: Db) {
  return db.airlineContact.findMany({ orderBy: [{ lastVerifiedAt: 'asc' }, { carrier: 'asc' }] });
}

export function getAirlineContact(db: Db, carrier: string) {
  return db.airlineContact.findUnique({ where: { carrier: carrier.toUpperCase() } });
}

export function upsertAirlineContact(db: Db, input: AirlineContactInput) {
  const { carrier, ...data } = input;
  return db.airlineContact.upsert({ where: { carrier }, create: input, update: data });
}

export function markAirlineContactVerified(
  db: Db,
  carrier: string,
  verifiedBy: string,
  now = new Date(),
) {
  return db.airlineContact.update({
    where: { carrier },
    data: { lastVerifiedAt: now, verifiedBy },
  });
}

export function deleteAirlineContact(db: Db, carrier: string) {
  return db.airlineContact.deleteMany({ where: { carrier } });
}

export async function airlineStats(db: Db, now = new Date()) {
  const [contacts, staleContacts] = await Promise.all([
    db.airlineContact.count(),
    db.airlineContact.count({ where: { lastVerifiedAt: { lt: staleCutoff(now) } } }),
  ]);
  return { contacts, staleContacts };
}
