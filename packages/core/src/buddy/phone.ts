import { randomInt } from 'node:crypto';
import { ProviderNotConfiguredError } from '../providers/errors';

/** "+994 50 123-45-67" → "+994501234567"; null unless it looks like an E.164 mobile number. */
export function normalizePhone(input: string): string | null {
  const s = input.trim().replace(/[\s().-]/g, '');
  const withPlus = s.startsWith('00') ? `+${s.slice(2)}` : s;
  return /^\+[1-9]\d{7,14}$/.test(withPlus) ? withPlus : null;
}

/** "+994501234567" → "+994 •••• 67". */
export function maskPhone(phone: string): string {
  return `${phone.slice(0, 4)} •••• ${phone.slice(-2)}`;
}

export interface PhoneVerifier {
  readonly name: string;
  /** Sends a one-time code by SMS. */
  send(phone: string): Promise<void>;
  /** True if the code is right (and not expired). */
  check(phone: string, code: string): Promise<boolean>;
}

/**
 * Development only: keeps codes in memory and prints them to the server log.
 * Not available in production unless ALLOW_MOCK_PHONE=1.
 */
export class MockPhoneVerifier implements PhoneVerifier {
  readonly name = 'mock';
  private readonly codes = new Map<string, { code: string; expires: number }>();
  constructor(
    private readonly log: (line: string) => void = console.log,
    private readonly now: () => number = Date.now,
  ) {}
  async send(phone: string) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    this.codes.set(phone, { code, expires: this.now() + 10 * 60_000 });
    this.log(`[phone:mock] code for ${maskPhone(phone)}: ${code}`);
  }
  async check(phone: string, code: string) {
    const c = this.codes.get(phone);
    if (!c || c.expires < this.now() || c.code !== code.trim()) return false;
    this.codes.delete(phone);
    return true;
  }
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Twilio Verify (https://www.twilio.com/docs/verify/api): codes are generated and kept by Twilio. */
export class TwilioVerifyPhoneVerifier implements PhoneVerifier {
  readonly name = 'twilio';
  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly serviceSid: string,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}
  private post(path: string, form: Record<string, string>) {
    return this.fetchImpl(`https://verify.twilio.com/v2/Services/${this.serviceSid}/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(form).toString(),
    });
  }
  async send(phone: string) {
    const res = await this.post('Verifications', { To: phone, Channel: 'sms' });
    if (!res.ok) throw new Error(`Twilio Verify HTTP ${res.status}`);
  }
  async check(phone: string, code: string) {
    const res = await this.post('VerificationCheck', { To: phone, Code: code.trim() });
    if (res.status === 404) return false; // expired or already used
    if (!res.ok) throw new Error(`Twilio Verify HTTP ${res.status}`);
    const body = (await res.json()) as { status?: unknown };
    return body.status === 'approved';
  }
}

/** PHONE_VERIFIER=mock (default outside production) | twilio. */
export function createPhoneVerifier(
  env: Record<string, string | undefined> = process.env,
): PhoneVerifier | null {
  const name = env.PHONE_VERIFIER || (env.NODE_ENV === 'production' ? 'none' : 'mock');
  if (name === 'none') return null;
  if (name === 'mock') {
    if (env.NODE_ENV === 'production' && env.ALLOW_MOCK_PHONE !== '1') return null;
    return new MockPhoneVerifier();
  }
  if (name === 'twilio') {
    for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID'])
      if (!env[k]) throw new ProviderNotConfiguredError('TwilioVerifyPhoneVerifier', k);
    return new TwilioVerifyPhoneVerifier(
      env.TWILIO_ACCOUNT_SID as string,
      env.TWILIO_AUTH_TOKEN as string,
      env.TWILIO_VERIFY_SERVICE_SID as string,
    );
  }
  throw new Error(`Unknown PHONE_VERIFIER "${name}" (expected none | mock | twilio)`);
}
