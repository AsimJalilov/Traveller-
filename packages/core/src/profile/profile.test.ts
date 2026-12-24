import { describe, expect, it } from 'vitest';
import { isDeleteConfirmed, parseProfileInput, safeNextPath } from './profile';

describe('parseProfileInput', () => {
  it('normalizes a valid profile', () => {
    const r = parseProfileInput({
      passportCountryCode: 'AZ',
      homeAirport: ' gyd ',
      locale: 'az',
      displayName: ' Ali ',
    });
    expect(r).toEqual({
      ok: true,
      data: {
        passportCountryCode: 'AZ',
        homeAirport: 'GYD',
        locale: 'az',
        currency: 'AZN',
        displayName: 'Ali',
      },
    });
  });

  it('allows an empty home airport and name', () => {
    const r = parseProfileInput({
      passportCountryCode: 'TR',
      homeAirport: '',
      locale: 'tr',
      currency: 'EUR',
      displayName: '',
    });
    expect(r).toEqual({
      ok: true,
      data: {
        passportCountryCode: 'TR',
        homeAirport: null,
        locale: 'tr',
        currency: 'EUR',
        displayName: null,
      },
    });
  });

  it('reports every invalid field', () => {
    const r = parseProfileInput({
      passportCountryCode: 'US',
      homeAirport: 'GY1',
      locale: 'de',
      currency: 'GBP',
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.fields.sort()).toEqual(['currency', 'homeAirport', 'locale', 'passportCountryCode']);
  });
});

describe('isDeleteConfirmed', () => {
  it.each([
    ['DELETE', true],
    [' delete ', true],
    ['SİL', false],
    [undefined, false],
  ])('%s → %s', (v, ok) => expect(isDeleteConfirmed(v)).toBe(ok));
});

describe('safeNextPath', () => {
  it.each([
    ['/az/profile', '/az/profile'],
    ['https://evil.com', '/'],
    ['//evil.com', '/'],
    ['/\\evil.com', '/'],
    [null, '/'],
  ])('%s → %s', (v, expected) => expect(safeNextPath(v)).toBe(expected));
});

import { flagEmoji } from '../flag';
describe('flagEmoji', () => {
  it('converts codes and rejects junk', () => {
    expect(flagEmoji('az')).toBe('🇦🇿');
    expect(flagEmoji('AZE')).toBe('');
  });
});
