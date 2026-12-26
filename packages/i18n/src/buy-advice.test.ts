import { describe, expect, it } from 'vitest';
import {
  buildBuyAdviceMessage,
  buyAdviceFootnote,
  buyAdviceLine,
  buyAdviceReasonText,
  type AdviceReasonLike,
} from './buy-advice';
import { LOCALES } from './locales';
import { buildTripReminderMessage } from './trip-message';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const codes: AdviceReasonLike[] = [
  { code: 'belowUsual', params: { pct: 12 } },
  { code: 'aboveUsual', params: { pct: 15 } },
  { code: 'nearUsual', params: { pct: 0, dir: 'same' } },
  { code: 'nearUsual', params: { pct: 4, dir: 'below' } },
  { code: 'lowestSeen', params: { n: 18 } },
  { code: 'nearDeparture', params: { days: 10 } },
  { code: 'routeRises', params: { percent: 15 } },
  { code: 'falling', params: {} },
  { code: 'rising', params: {} },
  { code: 'daysLeft', params: { days: 40 } },
  { code: 'fewChecks', params: { n: 3, days: 2 } },
  { code: 'noPrices', params: {} },
];

describe('buy advice texts', () => {
  it('az wording as designed', () => {
    const t = (i: number) =>
      buyAdviceReasonText('az', codes[i] ?? { code: 'noPrices', params: {} });
    expect(t(0)).toBe('Qiymət adi səviyyədən 12% aşağıdır.');
    expect(t(4)).toBe('Son 18 yoxlamanın ən aşağı qiymətidir.');
    expect(t(5)).toBe('Uçuşa 10 gün qalıb, qiymət adi səviyyədədir.');
    expect(t(1)).toBe('Qiymət adi səviyyədən 15% yuxarıdır.');
    expect(t(7)).toBe('Son yoxlamalarda qiymət düşür.');
    expect(t(9)).toBe('Uçuşa 40 gün var.');
    expect(t(10)).toBe('Hələ cəmi 3 yoxlama var — 2 gün sonra baxın.');
  });

  it.each(LOCALES)('%s: every reason is filled in (no {placeholders})', (locale) => {
    for (const r of codes) {
      const s = buyAdviceReasonText(locale, r);
      expect(s.length).toBeGreaterThan(5);
      expect(s).not.toMatch(/\{\w+\}/);
    }
  });

  it('few checks without a "look again" hint when the departure comes first', () => {
    expect(buyAdviceReasonText('az', { code: 'fewChecks', params: { n: 2, days: 0 } })).toBe(
      'Hələ cəmi 2 yoxlama var.',
    );
    expect(buyAdviceReasonText('ru', { code: 'fewChecks', params: { n: 5, days: 0 } })).toBe(
      'Пока всего 5 проверок.',
    );
  });

  it('ru plurals', () => {
    expect(buyAdviceReasonText('ru', { code: 'daysLeft', params: { days: 21 } })).toBe(
      'До вылета 21 день.',
    );
    expect(buyAdviceReasonText('ru', { code: 'daysLeft', params: { days: 5 } })).toBe(
      'До вылета 5 дней.',
    );
  });

  it('footnote with the number of checks', () => {
    expect(plain(buyAdviceFootnote('en', 12, new Date('2026-12-26T10:00:00Z')))).toMatch(
      /^Based on 12 checks · last check Dec 26, 14:00$/,
    );
  });

  it('one-time message: route, reason, amount, estimate', () => {
    const m = buildBuyAdviceMessage('az', {
      origin: 'GYD',
      destination: 'TBS',
      destinationName: 'Gürcüstan',
      reason: { code: 'belowUsual', params: { pct: 12 } },
      priceCents: 14_200,
      currency: 'AZN',
      url: 'https://app.test/az/alerts/a1',
    });
    expect(plain(m.text)).toBe(
      'GYD → Gürcüstan (TBS): indi almaq üçün yaxşı vaxt ola bilər — Qiymət adi səviyyədən 12% aşağıdır. İndi 142 ₼. Təxmindir.',
    );
    expect(m.linkLabel).toBe('Qiymətə bax');
  });

  it.each(LOCALES)('%s: trip price update gets the advice line', (locale) => {
    const base = {
      kind: 'price' as const,
      origin: 'GYD',
      destination: 'TBS',
      priceCents: 20_000,
      previousCents: 21_000,
      currency: 'USD',
      direction: 'down' as const,
      percent: 5,
      everyDays: 3,
      url: 'https://app.test/trips/t1',
    };
    const without = buildTripReminderMessage(locale, base);
    const advice = { state: 'wait' as const, reasons: [{ code: 'falling', params: {} }] };
    const withLine = buildTripReminderMessage(locale, { ...base, advice });
    expect(withLine.text.startsWith(without.text)).toBe(true);
    expect(withLine.text).toContain(buyAdviceLine(locale, advice));
    expect(withLine.subject).toBe(without.subject);
  });

  it('trip price update with the one-time buy wording', () => {
    const m = buildTripReminderMessage('en', {
      kind: 'price',
      origin: 'GYD',
      destination: 'TBS',
      priceCents: 20_000,
      previousCents: null,
      currency: 'USD',
      direction: 'first',
      percent: 0,
      everyDays: 3,
      url: 'https://app.test/trips/t1',
      advice: {
        state: 'buy',
        reasons: [{ code: 'nearDeparture', params: { days: 10 } }],
        buyNow: true,
      },
    });
    expect(m.text).toContain('it may be a good time to buy — 10 days to departure');
  });
});
