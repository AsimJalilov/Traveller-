import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FieldCipher, createFieldCipher, isEncrypted } from './field';

const key = randomBytes(32);

describe('FieldCipher', () => {
  it('round-trips and never stores plaintext', () => {
    const c = new FieldCipher(key);
    const enc = c.encrypt('123456789');
    expect(isEncrypted(enc)).toBe(true);
    expect(enc).not.toContain('123456789');
    expect(c.decrypt(enc)).toBe('123456789');
    expect(c.encrypt('123456789')).not.toBe(enc); // random IV
  });

  it('passes legacy plaintext through and handles null', () => {
    const c = new FieldCipher(key);
    expect(c.decrypt('legacy-chat-id')).toBe('legacy-chat-id');
    expect(c.encryptNullable(null)).toBeNull();
    expect(c.decryptNullable(null)).toBeNull();
  });

  it('detects tampering and wrong keys', () => {
    const c = new FieldCipher(key);
    const enc = c.encrypt('secret');
    const parts = enc.split('.');
    parts[3] = Buffer.from('xxxxxx').toString('base64url');
    expect(() => c.decrypt(parts.join('.'))).toThrow();
    expect(() => new FieldCipher(randomBytes(32)).decrypt(enc)).toThrow();
  });

  it('blind index is deterministic, keyed and not the plaintext', () => {
    const a = new FieldCipher(key);
    expect(a.blindIndex('42')).toBe(a.blindIndex('42'));
    expect(a.blindIndex('42')).not.toBe(a.blindIndex('43'));
    expect(new FieldCipher(randomBytes(32)).blindIndex('42')).not.toBe(a.blindIndex('42'));
  });

  it('requires a 32-byte key and refuses to run keyless in production', () => {
    expect(() => new FieldCipher(randomBytes(16))).toThrow(/32 bytes/);
    expect(() => createFieldCipher({ NODE_ENV: 'production' })).toThrow(/required in production/);
    expect(createFieldCipher({ NODE_ENV: 'test' })).toBeInstanceOf(FieldCipher);
    const k = key.toString('base64');
    const c1 = createFieldCipher({ FIELD_ENCRYPTION_KEY: k });
    expect(createFieldCipher({ FIELD_ENCRYPTION_KEY: k }).decrypt(c1.encrypt('x'))).toBe('x');
  });
});
