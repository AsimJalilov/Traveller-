import { describe, expect, it } from 'vitest';
import { createDevSessionToken, verifyDevSessionToken } from './dev-session';

describe('dev session token', () => {
  const now = 1_800_000_000_000;

  it('round-trips and lowercases the email', () => {
    const token = createDevSessionToken('Ali@Example.com', now, 'k');
    expect(verifyDevSessionToken(token, now, 'k')).toEqual({ email: 'ali@example.com', iat: now });
  });

  it('rejects a tampered payload', () => {
    const [, sig] = createDevSessionToken('a@b.c', now, 'k').split('.');
    const forged = Buffer.from(JSON.stringify({ email: 'admin@b.c', iat: now })).toString(
      'base64url',
    );
    expect(verifyDevSessionToken(`${forged}.${sig}`, now, 'k')).toBeNull();
  });

  it('rejects a token signed with another key', () => {
    expect(verifyDevSessionToken(createDevSessionToken('a@b.c', now, 'k1'), now, 'k2')).toBeNull();
  });

  it('expires after 30 days', () => {
    const token = createDevSessionToken('a@b.c', now, 'k');
    expect(verifyDevSessionToken(token, now + 31 * 86_400_000, 'k')).toBeNull();
  });

  it('rejects garbage', () => {
    expect(verifyDevSessionToken('garbage', now, 'k')).toBeNull();
    expect(verifyDevSessionToken(undefined, now, 'k')).toBeNull();
  });
});
