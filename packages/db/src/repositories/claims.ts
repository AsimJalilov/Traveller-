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
  /** Success fee in the authorisation the passenger will sign. */
  feePercent: number;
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

// ---------- Sending (worker) ----------

const recipientInclude = { include: { pushSubscriptions: true } } as const;

/** Signed claims waiting to be sent, and those waiting for an airline address. */
export function claimsToSubmit(db: Db, take = 50) {
  return db.claim.findMany({
    where: { status: { in: ['signed', 'needs_contact'] } },
    orderBy: { signedAt: 'asc' },
    take,
  });
}

export function decryptClaim<
  T extends {
    passengerName: string;
    bookingRef: string;
    payoutIban: string | null;
    signatureName: string | null;
  },
>(c: T) {
  return decrypt(c);
}

/**
 * Takes the claim for sending. Only one caller wins, so a claim is never sent twice
 * even with several workers.
 */
export async function beginSubmission(db: Db, id: string, to: string, now = new Date()) {
  const r = await db.claim.updateMany({
    where: { id, status: { in: ['signed', 'needs_contact'] } },
    data: { status: 'submitted', submittedTo: to, submittedAt: now },
  });
  return r.count === 1;
}

export async function completeSubmission(db: Db, id: string, messageId: string) {
  await db.$transaction([
    db.claim.update({ where: { id }, data: { submissionId: messageId } }),
    db.claimEvent.create({ data: { claimId: id, status: 'submitted' } }),
  ]);
}

/** Sending failed: back to "signed" so the next run retries. */
export async function abortSubmission(db: Db, id: string) {
  await db.claim.updateMany({
    where: { id, status: 'submitted', submissionId: null },
    data: { status: 'signed', submittedTo: null, submittedAt: null },
  });
}

/** No verified airline address yet: tell the passenger once, keep waiting. */
export async function markNeedsContact(db: Db, id: string) {
  const r = await db.claim.updateMany({
    where: { id, status: 'signed' },
    data: { status: 'needs_contact' },
  });
  if (r.count === 1) await db.claimEvent.create({ data: { claimId: id, status: 'needs_contact' } });
  return r.count === 1;
}

// ---------- Passenger notifications (worker) ----------

export function pendingClaimEvents(db: Db, take = 100) {
  return db.claimEvent.findMany({
    where: { notifiedAt: null },
    orderBy: { createdAt: 'asc' },
    take,
    include: {
      claim: {
        select: {
          id: true,
          flightNumber: true,
          flightDate: true,
          currency: true,
          payoutMinor: true,
          user: recipientInclude,
        },
      },
    },
  });
}

export function markEventNotified(db: Db, id: string, now = new Date()) {
  // updateMany: the claim may have been deleted with its account meanwhile.
  return db.claimEvent.updateMany({ where: { id }, data: { notifiedAt: now } });
}

// ---------- Admin ----------

export const ADMIN_PAGE_SIZE = 25;

export async function adminListClaims(
  db: Db,
  filter: { status?: ClaimStatus; page?: number } = {},
) {
  const where = filter.status ? { status: filter.status } : {};
  const page = Math.max(1, filter.page ?? 1);
  const [items, total] = await Promise.all([
    db.claim.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        regime: true,
        carrier: true,
        flightNumber: true,
        flightDate: true,
        fromIata: true,
        toIata: true,
        amountClaimed: true,
        currency: true,
        receivedMinor: true,
        payoutMinor: true,
        updatedAt: true,
      },
    }),
    db.claim.count({ where }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export async function adminClaimCounts(db: Db) {
  const rows = await db.claim.groupBy({ by: ['status'], _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.status, r._count._all])) as Partial<
    Record<ClaimStatus, number>
  >;
}

export async function adminGetClaim(db: Db, id: string) {
  const c = await db.claim.findUnique({
    where: { id },
    include: {
      events: { orderBy: { createdAt: 'asc' } },
      user: { select: { email: true, locale: true } },
    },
  });
  return c ? decrypt(c) : null;
}

export class ClaimTransitionError extends Error {}

/**
 * Moves a claim from the status the admin saw to the next one. Fails if someone else changed it
 * meanwhile or the transition is not allowed (checked by the caller with canAdminTransition).
 */
export async function adminSetStatus(
  db: Db,
  id: string,
  from: ClaimStatus,
  to: ClaimStatus,
  extra: {
    note: string | null;
    airlineRef: string | null;
    settlement?: { receivedMinor: number; feeMinor: number; payoutMinor: number };
  },
) {
  return db.$transaction(async (tx) => {
    const r = await tx.claim.updateMany({
      where: { id, status: from },
      data: {
        status: to,
        ...(extra.airlineRef ? { airlineRef: extra.airlineRef } : {}),
        ...(extra.settlement ?? {}),
      },
    });
    if (r.count !== 1) throw new ClaimTransitionError(`Claim ${id} is no longer ${from}`);
    await tx.claimEvent.create({ data: { claimId: id, status: to, note: extra.note } });
  });
}
