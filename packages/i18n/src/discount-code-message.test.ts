import { describe, expect, it } from 'vitest';
import { LOCALES, isPluralMessage, messages } from './index';
import { buildDiscountCodeNotice, discountReasonText } from './discount-code-message';

const FORBIDDEN = /kupon|vauç|vauc|voucher|coupon|купон|ваучер/i;

/** Every string under a namespace, with its key path. */
function strings(obj: unknown, prefix: string, out: [string, string][] = []): [string, string][] {
  if (typeof obj === 'string') out.push([prefix, obj]);
  else if (isPluralMessage(obj))
    for (const v of Object.values(obj)) out.push([prefix, v as string]);
  else if (obj && typeof obj === 'object')
    for (const [k, v] of Object.entries(obj)) strings(v, `${prefix}.${k}`, out);
  return out;
}

describe('discount codes wording (AC 9)', () => {
  it.each(LOCALES)('%s: no coupon / voucher words outside whatNot', (locale) => {
    const m = messages[locale];
    const all = [
      ...strings(m.discountCodes, 'discountCodes'),
      ...strings(m.admin.discountCodes, 'admin.discountCodes'),
      ...strings(m.mobile.discountCodes, 'mobile.discountCodes'),
      ['nav.discountCodes', m.nav.discountCodes] as [string, string],
      ['mobile.menu.discountCodes', m.mobile.menu.discountCodes] as [string, string],
    ];
    const bad = all.filter(([k, v]) => !k.startsWith('discountCodes.whatNot') && FORBIDDEN.test(v));
    expect(bad).toEqual([]);
  });
  it.each(LOCALES)('%s: section and category names', (locale) => {
    const c = messages[locale].discountCodes.categories;
    expect(Object.keys(c)).toEqual(['all', 'hotel', 'airline', 'tour', 'bus', 'train']);
  });
  it('az names match the spec', () => {
    const t = messages.az.discountCodes;
    expect(t.title).toBe('Endirim kodları');
    expect(Object.values(t.categories)).toEqual([
      'Hamısı',
      'Otel',
      'Hava yolları',
      'Turlar',
      'Avtobus',
      'Qatar',
    ]);
    expect(messages.en.discountCodes.title).toBe('Discount codes');
    expect(messages.ru.discountCodes.title).toBe('Промокоды');
    expect(messages.tr.discountCodes.title).toBe('İndirim kodları');
  });
});

describe('buildDiscountCodeNotice (AC 33)', () => {
  it.each(LOCALES)('%s: every kind, never with a code', (locale) => {
    const url = 'https://site.test/x';
    const all = [
      buildDiscountCodeNotice(locale, {
        kind: 'approved',
        brand: 'AZAL',
        category: 'airline',
        percent: 15,
        url,
      }),
      buildDiscountCodeNotice(locale, {
        kind: 'expiring',
        brand: 'AZAL',
        category: 'airline',
        percent: 15,
        url,
      }),
      buildDiscountCodeNotice(locale, {
        kind: 'rejected',
        brand: 'AZAL',
        reason: discountReasonText(locale, 'admin:scam'),
        url,
      }),
      buildDiscountCodeNotice(locale, {
        kind: 'hidden',
        brand: 'AZAL',
        reason: discountReasonText(locale, 'admin:takedown'),
        url,
      }),
      buildDiscountCodeNotice(locale, { kind: 'claimed', count: 2, url }),
    ];
    for (const n of all) {
      expect(n.subject).not.toMatch(/\{\w+\}/);
      expect(n.linkLabel.length).toBeGreaterThan(0);
      expect(FORBIDDEN.test(n.subject + n.text)).toBe(false);
    }
    expect(all[0]?.subject).toContain('AZAL');
    expect(all[0]?.subject).toContain('15');
  });
  it('words the reason in az', () => {
    expect(
      buildDiscountCodeNotice('az', {
        kind: 'rejected',
        brand: 'AJet',
        reason: discountReasonText('az', 'admin:sale'),
        url: '',
      }).subject,
    ).toBe('AJet endirim kodunuz rədd edildi: Pulla satılır və ya dəyişdirilir.');
    expect(discountReasonText('az', 'auto')).toBe('Şikayətlərə görə gizlədilib. Admin yoxlayacaq.');
    expect(buildDiscountCodeNotice('az', { kind: 'claimed', count: 2, url: '' }).subject).toBe(
      'Bir dəfəlik kodlarınızdan 2-i bu gün götürüldü.',
    );
  });
});
