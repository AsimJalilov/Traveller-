import { describe, expect, it } from 'vitest';
import { buildHolidayReminderMessage, holidayRange } from './holiday-message';

const names = { az: 'Novruz bayramı', en: 'Novruz', ru: 'Новруз байрамы', tr: 'Nevruz Bayramı' };

describe('holiday reminder message', () => {
  it('names the holiday, the span, up to 3 deals with visa words and the link', () => {
    const m = buildHolidayReminderMessage('az', {
      step: '8',
      names,
      restStart: '2030-03-20',
      restEnd: '2030-03-24',
      deals: [
        { country: 'Gürcüstan', visa: 'Vizasız', amount: '312 ₼' },
        { country: 'Türkiyə', visa: 'Vizasız', amount: '350 ₼' },
        { country: 'BƏƏ', visa: 'Gəlişdə viza', amount: '420 ₼' },
        { country: 'Misir', visa: 'e-Viza', amount: '500 ₼' },
      ],
      url: 'https://example.test/az/holidays/p1',
    });
    expect(m.text).toContain('Novruz bayramı: 20–24 mart');
    expect(m.text).toContain('8 həftə');
    expect(m.text).toContain('Gürcüstan · Vizasız · 312 ₼-dən');
    expect(m.text).not.toContain('Misir');
    expect(m.text).toContain('https://example.test/az/holidays/p1');
  });

  it('goes without prices when pricing failed, and "changed" lists no deals', () => {
    const base = { names, restStart: '2030-03-20', restEnd: '2030-03-24', url: 'u' };
    const late = buildHolidayReminderMessage('en', { ...base, step: 'late', deals: [] });
    expect(late.text).toMatch(/^Just announced — Novruz: March 20\s?–\s?24\. See: u$/u);
    const changed = buildHolidayReminderMessage('ru', {
      ...base,
      step: 'changed',
      deals: [{ country: 'X', visa: 'Y', amount: '1' }],
    });
    expect(changed.text).not.toContain('X');
  });

  it('formats ranges across years with the year', () => {
    expect(holidayRange('az', '2030-12-31', '2031-01-02')).toMatch(/2030.*2031/);
    expect(holidayRange('az', '2030-06-15', '2030-06-15')).toBe('15 iyun');
  });
});
