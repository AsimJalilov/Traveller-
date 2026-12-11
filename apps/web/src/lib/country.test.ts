import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@travelapp/db', () => ({ countries: [], getPrisma: () => ({}) }));

const { pickTips } = await import('./country');

describe('pickTips', () => {
  it('uses the requested locale', () => {
    expect(pickTips({ az: ['a'], en: ['e'], ru: ['r'] }, 'ru')).toEqual(['r']);
  });
  it('falls back to en, then az', () => {
    expect(pickTips({ az: ['a'], en: ['e'], tr: [] }, 'tr')).toEqual(['e']);
    expect(pickTips({ az: ['a'] }, 'ru')).toEqual(['a']);
  });
  it('handles malformed data', () => {
    expect(pickTips(null, 'az')).toEqual([]);
    expect(pickTips({ az: 'not-an-array' }, 'az')).toEqual([]);
    expect(pickTips({ az: ['ok', 3] }, 'az')).toEqual(['ok']);
  });
});
