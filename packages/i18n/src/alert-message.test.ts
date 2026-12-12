import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import { buildAlertMessage } from './alert-message';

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
    expect(m.subject).toBe('GYD → Georgia (TBS): price dropped 25% — $150');
  });
  it('has no unfilled placeholders in any language', () => {
    for (const l of LOCALES) {
      const m = buildAlertMessage(l, { ...input, reason: 'drop', referenceCents: 12_000 });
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
