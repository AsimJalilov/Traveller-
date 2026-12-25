import { describe, expect, it } from 'vitest';
import { jwtIssuedAt, sessionPredatesDeletion } from './tombstone-rule';

describe('deleted account marker', () => {
  const deletedAt = new Date('2026-12-25T12:00:00Z');
  it('blocks sessions opened before the deletion', () => {
    expect(sessionPredatesDeletion(deletedAt, deletedAt.getTime() - 60_000)).toBe(true);
    expect(sessionPredatesDeletion(deletedAt, undefined)).toBe(true);
  });
  it('lets a new sign-in after the deletion create a fresh account', () => {
    expect(sessionPredatesDeletion(deletedAt, deletedAt.getTime() + 1)).toBe(false);
  });
  it('reads iat from a JWT in milliseconds', () => {
    const body = Buffer.from(JSON.stringify({ iat: 1_798_200_000 })).toString('base64url');
    expect(jwtIssuedAt(`x.${body}.y`)).toBe(1_798_200_000_000);
    expect(jwtIssuedAt('not-a-jwt')).toBeUndefined();
    expect(jwtIssuedAt(undefined)).toBeUndefined();
  });
});
