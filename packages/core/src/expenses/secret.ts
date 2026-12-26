import { createHash, randomBytes, randomInt } from 'node:crypto';
import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH, normalizeInviteCode } from './expenses';

/**
 * Invite secrets (server-only; `@travelapp/core/expenses-server`). Only SHA-256 hashes are
 * stored: the link token and the short code are shown to the owner once, when created.
 */

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

export const hashInviteToken = (token: string) => sha256(`expense-invite:token:${token}`);

/** Hash of a typed code after normalising it; null when it is not a well-formed code. */
export function hashInviteCode(raw: string): string | null {
  const code = normalizeInviteCode(raw);
  return code ? sha256(`expense-invite:code:${code}`) : null;
}

/** 32 random bytes (base64url) for the link and an 8-character Crockford base32 code. */
export function newInviteSecret() {
  const token = randomBytes(32).toString('base64url');
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++)
    code += INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  return {
    token,
    code,
    tokenHash: hashInviteToken(token),
    codeHash: sha256(`expense-invite:code:${code}`),
  };
}

/** A token from a link: base64url of 32 bytes (43 characters). */
export const isInviteToken = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
