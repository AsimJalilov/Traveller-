import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import { buildPassportExpiryMessage } from './passport-message';

const base = {
  expiresOn: '2027-12-15',
  blockedCount: 0,
  trips: [],
  url: 'https://travel.example/az/passport',
  schengenVerified: true,
};

describe('buildPassportExpiryMessage (AC12)', () => {
  it.each(LOCALES)('%s: date, counts, trips (max 3) and the link', (locale) => {
    const m = buildPassportExpiryMessage(locale, {
      ...base,
      step: '6',
      blockedCount: 4,
      trips: [
        { countryName: 'A-land', startDate: '2027-07-01' },
        { countryName: 'B-land', startDate: '2027-08-01' },
        { countryName: 'C-land', startDate: '2027-09-01' },
        { countryName: 'D-land', startDate: '2027-10-01' },
      ],
    });
    expect(m.subject).toMatch(/2027/);
    expect(m.text).toMatch(/2027/);
    expect(m.text).toContain('4');
    expect(m.text).toContain('A-land');
    expect(m.text).toContain('C-land');
    expect(m.text).not.toContain('D-land');
    expect(m.text).not.toMatch(/\{\w+\}/);
    expect(m.url).toBe(base.url);
    expect(m.linkLabel.length).toBeGreaterThan(2);
  });

  it('wording per step; Schengen named only when verified', () => {
    const az = (step: '9' | '6' | '3', schengenVerified = true) =>
      buildPassportExpiryMessage('az', { ...base, step, schengenVerified }).text;
    expect(az('9')).toContain('9 ay qalıb');
    expect(az('6')).toContain('6 ay qalıb');
    expect(az('3')).toContain('Şengen');
    expect(az('3', false)).not.toContain('Şengen');
    expect(az('9')).toContain('15 dekabr 2027');
    expect(buildPassportExpiryMessage('en', { ...base, step: '3' }).text).toContain('Schengen');
    expect(
      buildPassportExpiryMessage('ru', { ...base, step: '3', blockedCount: 2 }).text,
    ).toContain('2 стран');
  });
});
