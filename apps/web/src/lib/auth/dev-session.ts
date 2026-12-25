import { createHmac, timingSafeEqual } from 'node:crypto';

export const DEV_SESSION_COOKIE = 'dev_session';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function secret(): string {
  return process.env.DEV_AUTH_SECRET || 'local-dev-only-secret';
}

function sign(payload: string, key: string): string {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

export function createDevSessionToken(email: string, now = Date.now(), key = secret()): string {
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), iat: now })).toString(
    'base64url',
  );
  return `${payload}.${sign(payload, key)}`;
}

export function verifyDevSessionToken(
  token: string | undefined,
  now = Date.now(),
  key = secret(),
): { email: string; iat: number } | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload, key));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
      email?: unknown;
      iat?: unknown;
    };
    if (typeof data.email !== 'string' || typeof data.iat !== 'number') return null;
    if (now - data.iat > MAX_AGE_MS) return null;
    return { email: data.email, iat: data.iat };
  } catch {
    return null;
  }
}

/** Whether test sign-in asks for the shared DEV_AUTH_PASSWORD (hosted test sites). */
export function devPasswordRequired(): boolean {
  return !!process.env.DEV_AUTH_PASSWORD;
}

/** Constant-time check of the shared test password; true when none is configured. */
export function checkDevPassword(
  input: unknown,
  expected = process.env.DEV_AUTH_PASSWORD,
): boolean {
  if (!expected) return true;
  if (typeof input !== 'string') return false;
  const a = createHmac('sha256', 'dev-pw').update(input).digest();
  const b = createHmac('sha256', 'dev-pw').update(expected).digest();
  return timingSafeEqual(a, b);
}
