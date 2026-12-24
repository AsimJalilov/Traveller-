import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import {
  buildAlertMessage,
  buildClaimStatusMessage,
  buildReminderMessage,
  buildSlotMessage,
} from './alert-message';

const input = {
  origin: 'GYD',
  destination: 'TBS',
  destinationName: 'Georgia',
  priceCents: 9_000,
  targetCents: 10_000,
  currency: 'USD',
  departDate: '2027-02-03',
  returnDate: '2027-02-08',
  reason: 'target' as const,
  url: 'https://app.test/en/alerts/a1',
};

/** Intl puts no-break spaces before the symbol; compare with plain spaces. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('buildAlertMessage', () => {
  it('builds a target message', () => {
    const m = buildAlertMessage('en', input);
    expect(m.subject).toBe('GYD → Georgia (TBS): $90 — target price reached');
    expect(m.text).toContain('$90 per person');
    expect(m.text).toContain('Your target: $100');
    expect(m.url).toBe(input.url);
  });
  it('reports the drop percentage', () => {
    const m = buildAlertMessage('en', {
      ...input,
      reason: 'drop',
      priceCents: 15_000,
      referenceCents: 20_000,
    });
    expect(m.subject).toBe('GYD → Georgia (TBS): price down 25% — $150 (−$50)');
    expect(m.text).toContain('Was $200, now $150 (−$50).');
  });
  it('reports a rise in the user currency (owner example: Bakı → İstanbul)', () => {
    const m = buildAlertMessage('az', {
      ...input,
      destination: 'IST',
      destinationName: 'Türkiyə',
      currency: 'AZN',
      reason: 'rise',
      priceCents: 51_750,
      referenceCents: 45_000,
    });
    expect(plain(m.subject)).toBe('GYD → Türkiyə (IST): qiymət 15% qalxdı — 517,50 ₼ (+67,50 ₼)');
    expect(plain(m.text)).toContain('Əvvəl 450 ₼, indi 517,50 ₼ (+67,50 ₼).');
  });
  it('reports a drop in azerbaijani with the amount', () => {
    const m = buildAlertMessage('az', {
      ...input,
      currency: 'AZN',
      reason: 'drop',
      priceCents: 38_200,
      referenceCents: 45_000,
    });
    expect(plain(m.subject)).toContain('qiymət 15% endi — 382 ₼ (−68 ₼)');
  });
  it('has no unfilled placeholders in any language', () => {
    for (const l of LOCALES)
      for (const reason of ['target', 'drop', 'rise'] as const) {
        const m = buildAlertMessage(l, { ...input, reason, referenceCents: 12_000 });
        expect(`${m.subject} ${m.text} ${m.linkLabel}`).not.toMatch(/\{\w+\}/);
      }
  });
});

describe('botTexts', async () => {
  const { botTexts } = await import('./alert-message');
  it('uses the account locale, then the Telegram language, then az', () => {
    expect(botTexts('ru').linked).toContain('Telegram подключён');
    expect(botTexts('tr-TR').help).toContain('TravelApp botuyum');
    expect(botTexts('de').help).toContain('Salam');
    expect(botTexts(undefined).help).toContain('Salam');
  });
});

describe('reminder and slot messages', () => {
  it('builds a reminder in the user language', () => {
    const m = buildReminderMessage('az', { countryName: 'Almaniya', url: 'https://x.gov' });
    expect(m.subject).toBe('Xatırlatma: Almaniya viza növbəsini yoxlayın');
    expect(m.url).toBe('https://x.gov');
  });
  it('formats the slot with date, time and centre', () => {
    const m = buildSlotMessage('en', {
      countryName: 'Germany',
      slotDate: '2027-01-14',
      slotTime: '10:30',
      centre: 'Baku',
      official: false,
      url: 'https://x.gov',
    });
    expect(m.subject).toBe('Germany: free visa appointment — Thu, January 14, 10:30 · Baku');
    expect(m.text).toContain('has not been verified');
    const o = buildSlotMessage('ru', {
      countryName: 'Германия',
      slotDate: '2027-01-14',
      slotTime: null,
      centre: null,
      official: true,
      url: 'u',
    });
    expect(o.text).toContain('официального источника');
    expect(o.subject).not.toContain('·');
  });
});

describe('buildClaimStatusMessage', () => {
  it('reports the payout in the passenger language', () => {
    const m = buildClaimStatusMessage('en', {
      flightNumber: 'TK1234',
      flightDate: '2026-11-02',
      status: 'paid',
      note: null,
      payoutMinor: 32_000,
      currency: 'EUR',
      url: 'https://app.test/en/compensation/claims/c1',
    });
    expect(m.subject).toBe('Claim TK1234 (Nov 2): Compensation received');
    expect(m.text).toContain('€320');
    expect(m.url).toContain('/claims/c1');
  });
  it('appends the admin note', () => {
    const m = buildClaimStatusMessage('az', {
      flightNumber: 'J2001',
      flightDate: '2026-11-02',
      status: 'rejected',
      note: 'Hava şəraiti göstərilib.',
      payoutMinor: null,
      currency: 'EUR',
      url: 'u',
    });
    expect(m.text.endsWith('Hava şəraiti göstərilib.')).toBe(true);
  });
});
