import { describe, expect, it } from 'vitest';
import {
  ConsoleClaimMailer,
  ResendClaimMailer,
  buildSubmissionEmail,
  canAdminTransition,
  createClaimMailer,
  isContactUsable,
  settle,
} from './workflow';

const facts = {
  claimId: 'c1',
  passengerName: 'Aysel Mammadova',
  bookingRef: 'ABC123',
  flightNumber: 'TK1234',
  flightDate: '2026-11-02',
  fromIata: 'IST',
  toIata: 'FRA',
  letter: 'Dear Sir or Madam,\n\nI claim EUR 400.',
  signatureName: 'Aysel Mammadova',
  signedAt: new Date('2026-11-10T10:00:00Z'),
  signatureHash: 'a'.repeat(64),
  feePercent: 25,
};

describe('claim workflow', () => {
  it('allows only forward admin transitions', () => {
    expect(canAdminTransition('submitted', 'paid')).toBe(true);
    expect(canAdminTransition('paid', 'payout_sent')).toBe(true);
    expect(canAdminTransition('draft', 'submitted')).toBe(false);
    expect(canAdminTransition('signed', 'submitted')).toBe(false);
    expect(canAdminTransition('payout_sent', 'paid')).toBe(false);
    expect(canAdminTransition('withdrawn', 'paid')).toBe(false);
  });

  it('keeps the agreed fee (25% now, 20% for older claims) and pays out the rest', () => {
    expect(settle(40_000, 25)).toEqual({
      receivedMinor: 40_000,
      feeMinor: 10_000,
      payoutMinor: 30_000,
    });
    expect(settle(40_000, 20)).toEqual({
      receivedMinor: 40_000,
      feeMinor: 8_000,
      payoutMinor: 32_000,
    });
    expect(() => settle(40_000, 80)).toThrow(RangeError);
    expect(settle(33_333, 20)).toEqual({
      receivedMinor: 33_333,
      feeMinor: 6_667,
      payoutMinor: 26_666,
    });
    expect(() => settle(0, 25)).toThrow(RangeError);
    expect(() => settle(10.5, 25)).toThrow(RangeError);
  });

  it('uses only verified, fresh airline contacts', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(isContactUsable(null, now)).toBe(false);
    expect(isContactUsable({ claimsEmail: null, lastVerifiedAt: now }, now)).toBe(false);
    expect(
      isContactUsable({ claimsEmail: 'c@x.com', lastVerifiedAt: new Date('2026-11-20') }, now),
    ).toBe(true);
    expect(
      isContactUsable({ claimsEmail: 'c@x.com', lastVerifiedAt: new Date('2026-10-01') }, now),
    ).toBe(false);
  });

  it('builds the airline email with the signed authorisation', () => {
    const m = buildSubmissionEmail(facts, 'claims@airline.test', 'claims@app.test');
    expect(m.subject).toContain('TK1234');
    expect(m.subject).toContain('ABC123');
    expect(m.text).toContain('I claim EUR 400.');
    expect(m.text).toContain('authorise TravelApp');
    expect(m.text).toContain('success fee of 25%');
    expect(m.text).toContain(`Document fingerprint (SHA-256): ${'a'.repeat(64)}`);
    expect(m.text).toContain('Please reply to: claims@app.test');
    expect(m.idempotencyKey).toBe('claim-c1');
    expect(m.text).not.toContain('Please pay');
    const paid = buildSubmissionEmail(
      facts,
      'claims@airline.test',
      null,
      'TravelApp LLC, IBAN AZ00 TEST',
    );
    expect(paid.text).toContain('Please pay the compensation to: TravelApp LLC, IBAN AZ00 TEST');
  });

  it('console mailer records without sending', async () => {
    const lines: string[] = [];
    const mailer = new ConsoleClaimMailer((l) => lines.push(l));
    const id = await mailer.send(buildSubmissionEmail(facts, 'claims@airline.test', null));
    expect(id).toBe('console-claim-c1');
    expect(lines[0]).toContain('*@airline.test');
    expect(lines[0]).not.toContain('Aysel');
  });

  it('resend mailer posts with an idempotency key', async () => {
    const calls: Array<{ headers: Record<string, string>; body: string }> = [];
    const mailer = new ResendClaimMailer(
      're_test',
      'Claims <claims@app.test>',
      async (_u, init) => {
        calls.push(init);
        return { ok: true, status: 200, json: async () => ({ id: 'msg_1' }) };
      },
    );
    expect(
      await mailer.send(buildSubmissionEmail(facts, 'claims@airline.test', 'r@app.test')),
    ).toBe('msg_1');
    expect(calls[0]?.headers['Idempotency-Key']).toBe('claim-c1');
    expect(JSON.parse(calls[0]?.body ?? '{}')).toMatchObject({
      to: ['claims@airline.test'],
      reply_to: 'r@app.test',
    });
    const failing = new ResendClaimMailer('k', 'f', async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
    }));
    await expect(failing.send(buildSubmissionEmail(facts, 'a@b.c', null))).rejects.toThrow('500');
  });

  it('picks the mailer from env', () => {
    expect(createClaimMailer({}).name).toBe('console');
    expect(createClaimMailer({ RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.c' }).name).toBe('resend');
    expect(() => createClaimMailer({ CLAIMS_MAILER: 'resend' })).toThrow(/RESEND_API_KEY/);
  });
});
