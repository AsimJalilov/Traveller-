import 'server-only';
import { createHash } from 'node:crypto';
import { getPrisma } from '@travelapp/db';
import { sessionPredatesDeletion } from './tombstone-rule';

/** Only a hash of the auth id is kept after deletion (no email, no name). */
export const authIdHash = (authId: string) => createHash('sha256').update(authId).digest('hex');

export function markAccountDeleted(authId: string) {
  const authIdHash_ = authIdHash(authId);
  return getPrisma().deletedAccount.upsert({
    where: { authIdHash: authIdHash_ },
    create: { authIdHash: authIdHash_ },
    update: { deletedAt: new Date() },
  });
}

/**
 * True when this identity belongs to a deleted account and the session was opened before the
 * deletion, so it must not quietly create a fresh empty account. Signing in again afterwards works.
 */
export async function deletedAccountBlocks(identity: {
  authId: string;
  issuedAt?: number;
}): Promise<boolean> {
  const mark = await getPrisma().deletedAccount.findUnique({
    where: { authIdHash: authIdHash(identity.authId) },
  });
  return !!mark && sessionPredatesDeletion(mark.deletedAt, identity.issuedAt);
}

export { jwtIssuedAt } from './tombstone-rule';
