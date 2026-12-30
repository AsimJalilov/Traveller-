import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_OPTIONS } from '@travelapp/core';
import {
  parseBatch,
  parseCardQuery,
  parseCode,
  parseDaysField,
  parseDaysText,
  parseSettings,
} from './input';

describe('travel map input', () => {
  it('parses country codes', () => {
    expect(parseCode(' ge ')).toBe('GE');
    expect(parseCode('GEO')).toBeNull();
    expect(parseCode(1)).toBeNull();
  });

  it('parses days from a body and from a text field', () => {
    expect(parseDaysField({ days: 5 })).toBe(5);
    expect(parseDaysField({ days: null })).toBeNull();
    expect(parseDaysField({ days: 0 })).toBe('invalid');
    expect(parseDaysField({ days: 3651 })).toBe('invalid');
    expect(parseDaysField({ days: 2.5 })).toBe('invalid');
    expect(parseDaysField({})).toBe('invalid');
    expect(parseDaysText('')).toBeNull();
    expect(parseDaysText(' 1 200 ')).toBe(1200);
    expect(parseDaysText('12a')).toBe('invalid');
    expect(parseDaysText('0')).toBe('invalid');
  });

  it('parses a picker batch, dropping duplicates and add+remove of the same code', () => {
    expect(
      parseBatch({ add: [{ code: 'ge' }, { code: 'GE', days: 3 }], remove: ['ge', 'tr'] }, 250),
    ).toEqual({ add: [{ code: 'GE' }], remove: ['TR'] });
    expect(parseBatch(null, 250)).toBe('invalid');
    expect(parseBatch({ add: 'GE' }, 250)).toBe('invalid');
    expect(parseBatch({ add: [{ code: 'XYZ' }] }, 250)).toBe('country_unknown');
    expect(parseBatch({ add: [{ code: 'GE', days: -1 }] }, 250)).toBe('days_invalid');
    expect(parseBatch({ remove: ['GE', 'TR', 'AE'] }, 2)).toBe('too_many');
  });

  it('parses settings and refuses unknown options (the logo cannot be switched off)', () => {
    expect(parseSettings({ visibility: 'public' }, DEFAULT_MAP_OPTIONS)).toEqual({
      visibility: 'public',
    });
    expect(parseSettings({ visibility: 'everyone' }, DEFAULT_MAP_OPTIONS)).toBe('options_invalid');
    expect(parseSettings({ options: { logo: false } }, DEFAULT_MAP_OPTIONS)).toBe(
      'options_invalid',
    );
    expect(parseSettings({ options: { names: true } }, DEFAULT_MAP_OPTIONS)).toEqual({
      options: { ...DEFAULT_MAP_OPTIONS, names: true },
    });
  });

  it('reads card query flags over the saved options', () => {
    const q = parseCardQuery(
      new URLSearchParams('format=story&visaFree=0&names=1'),
      DEFAULT_MAP_OPTIONS,
    );
    expect(q).toEqual({
      format: 'story',
      options: { days: true, visaFree: false, names: true, name: false },
    });
    expect(parseCardQuery(new URLSearchParams(''), DEFAULT_MAP_OPTIONS).format).toBe('square');
  });
});
