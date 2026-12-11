import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALES, getMessages, isPluralMessage, messages } from './index';

type Leaf = string | { [k: string]: string };

/** Flatten to { "a.b.c": leaf }, treating plural objects as a single leaf. */
function flatten(obj: unknown, prefix = '', out: Record<string, Leaf> = {}): Record<string, Leaf> {
  if (typeof obj === 'string' || isPluralMessage(obj)) {
    out[prefix] = obj as Leaf;
    return out;
  }
  for (const [k, v] of Object.entries(obj as object))
    flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

const placeholders = (leaf: Leaf) =>
  [
    ...new Set(
      (typeof leaf === 'string' ? [leaf] : Object.values(leaf)).flatMap(
        (s) => s.match(/\{\w+\}/g) ?? [],
      ),
    ),
  ].sort();

describe('i18n messages', () => {
  const reference = flatten(messages[DEFAULT_LOCALE]);
  const refKeys = Object.keys(reference).sort();

  it.each(LOCALES)('%s has exactly the same keys as az', (locale) => {
    expect(Object.keys(flatten(messages[locale])).sort()).toEqual(refKeys);
  });

  it.each(LOCALES)('%s uses the same placeholders as az', (locale) => {
    const flat = flatten(messages[locale]);
    for (const key of refKeys) {
      expect({ key, p: placeholders(flat[key] ?? '') }).toEqual({
        key,
        p: placeholders(reference[key] ?? ''),
      });
    }
  });

  it.each(LOCALES)('%s has no empty strings', (locale) => {
    for (const leaf of Object.values(flatten(messages[locale]))) {
      for (const s of typeof leaf === 'string' ? [leaf] : Object.values(leaf))
        expect(s.trim()).not.toBe('');
    }
  });

  it.each(LOCALES)('%s plural messages cover every CLDR category the language needs', (locale) => {
    const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
    for (const [key, leaf] of Object.entries(flatten(messages[locale]))) {
      if (typeof leaf === 'string') continue;
      for (const c of categories) {
        if (c === 'other') continue;
        // Integer-only categories matter for counts of days, people, nights…
        expect({ key, c, has: c in leaf }).toEqual({ key, c, has: true });
      }
    }
  });

  it('falls back to az for unknown locales', () => {
    expect(getMessages('de')).toBe(messages.az);
    expect(getMessages(undefined)).toBe(messages.az);
    expect(getMessages('ru')).toBe(messages.ru);
  });
});
