import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALES, getMessages, messages } from './index';

function keys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function leaves(obj: unknown): string[] {
  if (typeof obj === 'string') return [obj];
  return Object.values(obj as object).flatMap(leaves);
}

describe('i18n messages', () => {
  const reference = keys(messages[DEFAULT_LOCALE]).sort();

  it.each(LOCALES)('%s has exactly the same keys as az', (locale) => {
    expect(keys(messages[locale]).sort()).toEqual(reference);
  });

  it.each(LOCALES)('%s has no empty strings', (locale) => {
    for (const s of leaves(messages[locale])) expect(s.trim()).not.toBe('');
  });

  it('falls back to az for unknown locales', () => {
    expect(getMessages('de')).toBe(messages.az);
    expect(getMessages(undefined)).toBe(messages.az);
    expect(getMessages('ru')).toBe(messages.ru);
  });
});

import { format, negotiateLocale } from './index';

describe('format', () => {
  it('replaces placeholders and keeps unknown ones', () => {
    expect(format('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });
});

describe('negotiateLocale', () => {
  it.each([
    [null, 'az'],
    ['ru-RU,ru;q=0.9,en;q=0.8', 'ru'],
    ['de-DE,tr;q=0.5,en;q=0.7', 'en'],
    ['fr', 'az'],
  ])('%s → %s', (header, expected) => expect(negotiateLocale(header)).toBe(expected));
});
