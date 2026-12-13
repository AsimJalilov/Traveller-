import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  KycSignatureError,
  MockPhoneVerifier,
  TwilioVerifyPhoneVerifier,
  VeriffKycProvider,
  createKycProvider,
  createPhoneVerifier,
  isAdult,
  isBuddyVerified,
  maskPhone,
  missingSteps,
  normalizePhone,
} from './index';

describe('age', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  it('counts whole years', () => {
    expect(isAdult('2008-12-13', now)).toBe(true);
    expect(isAdult('2008-12-14', now)).toBe(false);
    expect(isAdult('1990-01-01', now)).toBe(true);
    expect(isAdult(null, now)).toBeNull();
    expect(isAdult('13/12/2008', now)).toBeNull();
  });
});

describe('phone numbers', () => {
  it('normalizes to E.164 and masks', () => {
    expect(normalizePhone('+994 50 123-45-67')).toBe('+994501234567');
    expect(normalizePhone('00994501234567')).toBe('+994501234567');
    expect(normalizePhone('0501234567')).toBeNull();
    expect(normalizePhone('+12')).toBeNull();
    expect(maskPhone('+994501234567')).toBe('+994 •••• 67');
  });

  it('mock codes work once and expire', async () => {
    const lines: string[] = [];
    let t = 0;
    const v = new MockPhoneVerifier(
      (l) => lines.push(l),
      () => t,
    );
    await v.send('+994501234567');
    const code = lines[0]?.match(/(\d{6})$/)?.[1] ?? '';
    expect(lines[0]).toContain('+994 •••• 67');
    expect(lines[0]).not.toContain('501234567');
    expect(await v.check('+994501234567', '000000' === code ? '111111' : '000000')).toBe(false);
    expect(await v.check('+994501234567', code)).toBe(true);
    expect(await v.check('+994501234567', code)).toBe(false);
    await v.send('+994501234567');
    const code2 = lines[1]?.match(/(\d{6})$/)?.[1] ?? '';
    t = 11 * 60_000;
    expect(await v.check('+994501234567', code2)).toBe(false);
  });

  it('twilio verify sends and checks', async () => {
    const calls: { url: string; body: string; auth: string }[] = [];
    const v = new TwilioVerifyPhoneVerifier('AC1', 'tok', 'VA1', async (url, init) => {
      calls.push({ url, body: init.body, auth: init.headers.Authorization ?? '' });
      return url.endsWith('VerificationCheck')
        ? {
            ok: true,
            status: 200,
            json: async () => ({
              status: init.body.includes('Code=123456') ? 'approved' : 'pending',
            }),
          }
        : { ok: true, status: 201, json: async () => ({}) };
    });
    await v.send('+994501234567');
    expect(calls[0]?.url).toBe('https://verify.twilio.com/v2/Services/VA1/Verifications');
    expect(calls[0]?.body).toBe('To=%2B994501234567&Channel=sms');
    expect(calls[0]?.auth).toBe(`Basic ${Buffer.from('AC1:tok').toString('base64')}`);
    expect(await v.check('+994501234567', '123456')).toBe(true);
    expect(await v.check('+994501234567', '000000')).toBe(false);
  });

  it('picks the verifier from env and refuses the mock in production', () => {
    expect(createPhoneVerifier({})?.name).toBe('mock');
    expect(createPhoneVerifier({ NODE_ENV: 'production' })).toBeNull();
    expect(createPhoneVerifier({ NODE_ENV: 'production', PHONE_VERIFIER: 'mock' })).toBeNull();
    expect(() => createPhoneVerifier({ PHONE_VERIFIER: 'twilio' })).toThrow(/TWILIO_ACCOUNT_SID/);
  });
});

describe('veriff', () => {
  const secret = 'shh';
  const sign = (body: string) => createHmac('sha256', secret).update(body).digest('hex');
  const v = new VeriffKycProvider('key', secret, 'https://veriff.test', async (url, init) => {
    expect(url).toBe('https://veriff.test/v1/sessions');
    expect(init.headers['X-AUTH-CLIENT']).toBe('key');
    expect(JSON.parse(init.body)).toEqual({
      verification: { callback: 'https://app.test/back', vendorData: 'u1' },
    });
    return {
      ok: true,
      status: 201,
      json: async () => ({ verification: { id: 's1', url: 'https://magic.veriff.test/v/s1' } }),
    };
  });

  it('starts a session with only our opaque user id', async () => {
    expect(await v.startSession({ userId: 'u1', returnUrl: 'https://app.test/back' })).toEqual({
      sessionId: 's1',
      url: 'https://magic.veriff.test/v/s1',
    });
  });

  it('accepts signed decisions and rejects forged ones', () => {
    const body = JSON.stringify({
      status: 'success',
      verification: {
        id: 's1',
        status: 'approved',
        person: { firstName: 'A', dateOfBirth: '1990-05-01' },
      },
    });
    const h = (sig: string) => new Headers({ 'x-hmac-signature': sig });
    expect(v.parseWebhook(body, h(sign(body)))).toEqual({
      sessionId: 's1',
      status: 'approved',
      dateOfBirth: '1990-05-01',
    });
    expect(() => v.parseWebhook(body, h(sign(body + 'x')))).toThrow(KycSignatureError);
    expect(() => v.parseWebhook(body, h(''))).toThrow(KycSignatureError);
    const other = JSON.stringify({ verification: { id: 's1', status: 'started' } });
    expect(v.parseWebhook(other, h(sign(other)))).toBeNull();
    const resub = JSON.stringify({ verification: { id: 's1', status: 'resubmission_requested' } });
    expect(v.parseWebhook(resub, h(sign(resub)))?.status).toBe('resubmission');
  });

  it('picks the provider from env', () => {
    expect(createKycProvider({})?.name).toBe('mock');
    expect(createKycProvider({ NODE_ENV: 'production' })).toBeNull();
    expect(() => createKycProvider({ KYC_PROVIDER: 'veriff' })).toThrow(/VERIFF_API_KEY/);
    expect(
      createKycProvider({ KYC_PROVIDER: 'veriff', VERIFF_API_KEY: 'k', VERIFF_SHARED_SECRET: 's' })
        ?.name,
    ).toBe('veriff');
  });
});

describe('trust', () => {
  const all = {
    emailVerified: true,
    phoneVerified: true,
    identity: 'approved' as const,
    over18: true,
  };
  it('needs email, phone, identity and 18+', () => {
    expect(isBuddyVerified(all)).toBe(true);
    expect(missingSteps(all)).toEqual([]);
    expect(isBuddyVerified({ ...all, over18: false })).toBe(false);
    expect(missingSteps({ ...all, over18: null })).toEqual(['age']);
    expect(
      missingSteps({ emailVerified: false, phoneVerified: false, identity: 'none', over18: null }),
    ).toEqual(['email', 'phone', 'identity']);
  });
});
