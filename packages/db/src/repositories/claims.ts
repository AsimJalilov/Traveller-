import type { ClaimStatus, PrismaClient } from '../generated/prisma/client';
import { fieldCipher } from '../crypto';

type Db = PrismaClient;

export const MAX_OPEN_CLAIMS = 20;

export class ClaimLimitError extends Error {
  constructor() {
    super(`At most ${MAX_OPEN_CLAIMS} open claims`);
  }
}

export interface NewClaim {
  regime: string;
  flightNumber: string;
  flightDate: Date;
  fromIata: string;
  toIata: string;
  carrier: string;
  disruption: string;
  reason: string;
  delayMinutes: number | null;
  noticeDays: number | null;
  distanceKm: number;
  amountClaimed: number;
  currency: string;
  passengerName: string;
  bookingRef: string;
  payoutIban: string | null;
  letter: string;
  letterProvider: string;
}

const OPEN: ClaimStatus[] = [
  'draft',
  'signed',
  'needs_contact',
  'submitted',
  'airline_replied',
  'escalated',
];

export async function createClaim(db: Db, userId: string, c: NewClaim) {
  const open = await db.claim.count({ where: { userId, status: { in: OPEN } } });
  if (open >= MAX_OPEN_CLAIMS) throw new ClaimLimitError();
  const cipher = fieldCipher();
  // One claim per passenger, flight and day: reuse an unsigned draft instead of duplicating.
  const existing = await db.claim.findFirst({
    where: {
      userId,
      flightNumber: c.flightNumber,
      flightDate: c.flightDate,
      status: { not: 'withdrawn' },
    },
  });
  if (existing && existing.status !== 'draft') return { id: existing.id, duplicate: true as const };
  const data = {
    ...c,
    passengerName: cipher.encrypt(c.passengerName),
    bookingRef: cipher.encrypt(c.bookingRef),
    payoutIban: cipher.encryptNullable(c.payoutIban),
  };
  if (existing) {
    await db.claim.update({ where: { id: existing.id }, data });
    return { id: existing.id, duplicate: false as const };
  }
  const created = await db.claim.create({
    data: { ...data, userId, events: { create: { status: 'draft' } } },
  });
  return { id: created.id, duplicate: false as const };
}

function decrypt<
  T extends {
    passengerName: string;
    bookingRef: string;
    payoutIban: string | null;
    signatureName: string | null;
  },
>(c: T) {
  const cipher = fieldCipher();
  return {
    ...c,
    passengerName: cipher.decrypt(c.passengerName),
    bookingRef: cipher.decrypt(c.bookingRef),
    payoutIban: cipher.decryptNullable(c.payoutIban),
    signatureName: cipher.decryptNullable(c.signatureName),
  };
}

export async function listClaims(db: Db, userId: string) {
  return db.claim.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      flightNumber: true,
      flightDate: true,
      fromIata: true,
      toIata: true,
      amountClaimed: true,
      currency: true,
      payoutMinor: true,
      createdAt: true,
    },
  });
}

/** A claim of this user, decrypted, with its timeline; null if it is not theirs. */
export async function getClaim(db: Db, userId: string, id: string) {
  const c = await db.claim.findFirst({
    where: { id, userId },
    include: { events: { orderBy: { createdAt: 'asc' } } },
  });
  return c ? decrypt(c) : null;
}

export async function signClaim(
  db: Db,
  userId: string,
  id: string,
  sig: { name: string; signedAt: Date; hash: string },
) {
  const r = await db.claim.updateMany({
    where: { id, userId, status: 'draft' },
    data: {
      status: 'signed',
      signatureName: fieldCipher().encrypt(sig.name),
      signedAt: sig.signedAt,
      signatureHash: sig.hash,
    },
  });
  if (r.count === 1) await db.claimEvent.create({ data: { claimId: id, status: 'signed' } });
  return r.count === 1;
}

/** Only before the airline has been contacted. */
export async function withdrawClaim(db: Db, userId: string, id: string) {
  const r = await db.claim.updateMany({
    where: { id, userId, status: { in: ['draft', 'signed', 'needs_contact'] } },
    data: { status: 'withdrawn' },
  });
  if (r.count === 1) await db.claimEvent.create({ data: { claimId: id, status: 'withdrawn' } });
  return r.count === 1;
}
