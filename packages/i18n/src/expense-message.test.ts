import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import {
  amountPlaceholder,
  buildExpenseNotice,
  formatExpenseRate,
  formatExpenseAmount,
  shareSummaryText,
  signedExpenseAmount,
} from './expense-message';

describe('expense messages', () => {
  it('formats amounts with two decimals and the code', () => {
    expect(formatExpenseAmount('az', 1840, 'AZN')).toBe('18,40\u00a0AZN');
    expect(formatExpenseAmount('en', 123456, 'GEL')).toBe('1,234.56\u00a0GEL');
    expect(signedExpenseAmount('en', -1840, 'AZN')).toBe('−18.40\u00a0AZN');
    expect(signedExpenseAmount('en', 2400, 'AZN')).toBe('+24.00\u00a0AZN');
    // Rates use the same decimal separator as amounts.
    expect(formatExpenseRate('az', 631200)).toBe('0,6312');
    expect(formatExpenseRate('en', 631200)).toBe('0.6312');
    expect(formatExpenseRate('en', 4120)).toBe('0.00412');
    expect(amountPlaceholder('az')).toBe('0,00');
    expect(amountPlaceholder('en')).toBe('0.00');
  });

  it('notices name the trip, person, amounts and category, never a description', () => {
    const m = buildExpenseNotice('az', {
      kind: 'added',
      trip: 'Gürcüstan',
      name: 'Leyla',
      amountCents: 3156,
      shareCents: 1052,
      currency: 'AZN',
      category: 'food',
      url: 'https://site/az/trips/t1/expenses',
    });
    expect(m.subject).toBe(
      'Gürcüstan: Leyla 31,56\u00a0AZN xərc əlavə etdi (Yemək). Sizin payınız: 10,52\u00a0AZN.',
    );
    expect(m.url).toBe('https://site/az/trips/t1/expenses');
    expect(m.linkLabel).toBe('Xərclərə bax');
    const many = buildExpenseNotice('ru', {
      kind: 'addedMany',
      trip: 'Грузия',
      count: 3,
      balanceCents: -1840,
      currency: 'AZN',
      url: 'u',
    });
    expect(many.subject).toContain('3 новых расхода');
    expect(many.subject).toContain('−18,40');
    for (const locale of LOCALES)
      for (const kind of ['confirmAsk', 'markedPaid', 'confirmed', 'declined'] as const) {
        const x = buildExpenseNotice(locale, {
          kind,
          trip: 'T',
          name: 'Aysel',
          amountCents: 1200,
          currency: 'GEL',
          url: 'u',
        });
        expect(x.subject).toContain('Aysel');
        expect(x.subject).not.toMatch(/\{\w+\}/);
      }
  });

  it('share text: totals and transfers in the UI language, no descriptions', () => {
    const text = shareSummaryText('en', {
      trip: 'Georgia',
      currency: 'AZN',
      totalCents: 41260,
      count: 9,
      transfers: [{ from: 'Aysel', to: 'Leyla', amount: 1840 }],
    });
    expect(text).toBe(
      [
        'Georgia — expenses',
        'Total: 412.60\u00a0AZN (9 expenses)',
        '',
        'Who owes whom:',
        'Aysel → Leyla: 18.40\u00a0AZN',
        '',
        "Worked out with freevisly. The app doesn't move money.",
      ].join('\n'),
    );
    expect(
      shareSummaryText('az', {
        trip: 'X',
        currency: 'AZN',
        totalCents: 0,
        count: 0,
        transfers: [],
      }),
    ).toContain('Hamı hesablaşıb.');
  });
});
