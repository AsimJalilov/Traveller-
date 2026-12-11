import { describe, expect, it } from 'vitest';
import { VISA_TYPES, compareByEase, matchesVisaFilter } from './types';
import { isValidSourceUrl } from './source';

describe('matchesVisaFilter', () => {
  it('visa_free filter keeps only no-paperwork entries', () => {
    expect(VISA_TYPES.filter((t) => matchesVisaFilter(t, 'visa_free'))).toEqual([
      'visa_free',
      'visa_on_arrival',
    ]);
  });
  it('easy filter excludes only visa_required', () => {
    expect(VISA_TYPES.filter((t) => matchesVisaFilter(t, 'easy'))).not.toContain('visa_required');
    expect(VISA_TYPES.filter((t) => matchesVisaFilter(t, 'easy'))).toHaveLength(4);
  });
  it('all filter keeps everything', () => {
    expect(VISA_TYPES.every((t) => matchesVisaFilter(t, 'all'))).toBe(true);
  });
});

describe('compareByEase', () => {
  it('sorts visa_free first and visa_required last', () => {
    const sorted = [...VISA_TYPES].reverse().sort(compareByEase);
    expect(sorted[0]).toBe('visa_free');
    expect(sorted.at(-1)).toBe('visa_required');
  });
});

describe('isValidSourceUrl', () => {
  it.each([
    ['https://www.mfa.gov.az/en', true],
    ['http://insecure.example.com', false],
    ['not a url', false],
    ['https://localhost', false],
  ])('%s → %s', (url, ok) => expect(isValidSourceUrl(url)).toBe(ok));
});
