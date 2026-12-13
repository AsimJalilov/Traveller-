import type { TrustFacts } from '@travelapp/core/buddy';
import type { IdentityStatus, PrismaClient } from '../generated/prisma/client';
import { fieldCipher } from '../crypto';

type Db = PrismaClient;

export class PhoneTakenError extends Error {
  constructor() {
    super('This phone number is already verified on another account');
  }
}

export const phoneHash = (phone: string) => fieldCipher().blindIndex(`phone:${phone}`);

export async function trustFacts(
  db: Db,
  userId: string,
): Promise<TrustFacts & { phone: string | null }> {
  const u = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, verifiedPhone: true, identity: true, buddySuspension: true },
  });
  return {
    // Sign-in by magic link or Google proves the address.
    emailVerified: !!u.email,
    phoneVerified: !!u.verifiedPhone,
    phone: u.verifiedPhone ? fieldCipher().decrypt(u.verifiedPhone.phone) : null,
    identity: u.identity?.status ?? 'none',
    over18: u.identity?.over18 ?? null,
    suspended: !!u.buddySuspension,
  };
}

/** Saves a phone confirmed by SMS code. One phone can back only one account. */
export async function setVerifiedPhone(db: Db, userId: string, phone: string, now = new Date()) {
  const hash = phoneHash(phone);
  if (await isPhoneTaken(db, userId, phone)) throw new PhoneTakenError();
  const data = { phone: fieldCipher().encrypt(phone), phoneHash: hash, verifiedAt: now };
  try {
    await db.verifiedPhone.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  } catch (e) {
    // Unique index on phoneHash: another account confirmed the same phone at the same moment.
    if ((e as { code?: string }).code === 'P2002') throw new PhoneTakenError();
    throw e;
  }
}

export async function isPhoneTaken(db: Db, userId: string, phone: string) {
  const row = await db.verifiedPhone.findUnique({ where: { phoneHash: phoneHash(phone) } });
  return !!row && row.userId !== userId;
}

/** A new KYC session replaces an unfinished or failed one; an approved check is kept. */
export async function startIdentity(db: Db, userId: string, provider: string, sessionId: string) {
  const current = await db.identityVerification.findUnique({ where: { userId } });
  if (current?.status === 'approved') return false;
  await db.identityVerification.upsert({
    where: { userId },
    create: { userId, provider, sessionId },
    update: { provider, sessionId, status: 'started', over18: null, decidedAt: null },
  });
  return true;
}

/** Stores the provider's decision for a session. Returns the user id, or null for unknown sessions. */
export async function applyIdentityDecision(
  db: Db,
  sessionId: string,
  status: Exclude<IdentityStatus, 'started'>,
  over18: boolean | null,
  now = new Date(),
) {
  const v = await db.identityVerification.findUnique({ where: { sessionId } });
  if (!v) return null;
  // An approval is final for the session; later events (e.g. a stale "expired") don't undo it.
  if (v.status === 'approved') return v.userId;
  await db.identityVerification.update({
    where: { sessionId },
    data: { status, over18: status === 'approved' ? over18 : null, decidedAt: now },
  });
  return v.userId;
}

export function getIdentitySession(db: Db, sessionId: string) {
  return db.identityVerification.findUnique({ where: { sessionId } });
}
