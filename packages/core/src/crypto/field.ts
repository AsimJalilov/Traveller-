import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Field-level encryption for personal data at rest (server-only; `@travelapp/core/crypto`).
 * - encrypt/decrypt: AES-256-GCM, random 96-bit IV, stored as "v1.<iv>.<tag>.<ciphertext>" (base64url).
 * - blindIndex: HMAC-SHA256 of the plaintext, for exact-match lookups / unique constraints
 *   without storing the plaintext.
 * Separate keys for both are derived from FIELD_ENCRYPTION_KEY with HKDF.
 */

const PREFIX = 'v1.';

export class FieldCipher {
  private readonly encKey: Buffer;
  private readonly indexKey: Buffer;

  constructor(masterKey: Buffer) {
    if (masterKey.length !== 32) throw new Error('FIELD_ENCRYPTION_KEY must be 32 bytes (base64)');
    this.encKey = Buffer.from(
      hkdfSync('sha256', masterKey, Buffer.alloc(0), 'travelapp:field-enc:v1', 32),
    );
    this.indexKey = Buffer.from(
      hkdfSync('sha256', masterKey, Buffer.alloc(0), 'travelapp:blind-index:v1', 32),
    );
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encKey, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return PREFIX + [iv, tag, ct].map((b) => b.toString('base64url')).join('.');
  }

  /** Decrypts a stored value. Values without the prefix are legacy plaintext and returned as-is. */
  decrypt(stored: string): string {
    if (!isEncrypted(stored)) return stored;
    const [iv, tag, ct] = stored
      .slice(PREFIX.length)
      .split('.')
      .map((p) => Buffer.from(p, 'base64url'));
    if (!iv || !tag || !ct) throw new Error('Malformed encrypted field');
    const decipher = createDecipheriv('aes-256-gcm', this.encKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  }

  encryptNullable(plain: string | null): string | null {
    return plain === null ? null : this.encrypt(plain);
  }

  decryptNullable(stored: string | null): string | null {
    return stored === null ? null : this.decrypt(stored);
  }

  blindIndex(plain: string): string {
    return createHmac('sha256', this.indexKey).update(plain, 'utf8').digest('base64url');
  }
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(PREFIX);
}

const DEV_KEY = Buffer.alloc(32, 7); // only ever used outside production, with a warning

/** Reads FIELD_ENCRYPTION_KEY. Production refuses to start without one; dev/test fall back to a fixed key. */
export function createFieldCipher(
  env: Record<string, string | undefined> = process.env,
): FieldCipher {
  const raw = env.FIELD_ENCRYPTION_KEY?.trim();
  if (raw) return new FieldCipher(Buffer.from(raw, 'base64'));
  if (env.NODE_ENV === 'production')
    throw new Error('FIELD_ENCRYPTION_KEY is required in production (openssl rand -base64 32)');
  if (env.NODE_ENV !== 'test')
    console.warn('[crypto] FIELD_ENCRYPTION_KEY is not set — using an insecure development key');
  return new FieldCipher(DEV_KEY);
}
