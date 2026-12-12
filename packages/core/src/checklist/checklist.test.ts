import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import {
  MAX_CHECKLIST_ITEMS,
  checklistInputSchema,
  parseItemsJson,
  pickLocalized,
  summarizeProgress,
} from './checklist';

const today = new Date().toISOString().slice(0, 10);
const base = {
  passportCountryCode: 'az',
  destinationCode: 'de',
  intro: { az: '', en: 'Schengen short stay' },
  sourceUrl: 'https://baku.diplo.de/visa',
  appointmentUrl: '',
  appointmentProvider: ' ',
  waitlistInfo: {},
  lastVerifiedAt: today,
  verifiedBy: 'Admin',
  items: [{ label: { az: 'Pasport', en: 'Passport' }, required: true }],
};

describe('pickLocalized', () => {
  it('uses the locale, then en, then az', () => {
    expect(pickLocalized({ az: 'A', en: 'E', ru: 'R' }, 'ru')).toBe('R');
    expect(pickLocalized({ az: 'A', en: 'E' }, 'tr')).toBe('E');
    expect(pickLocalized({ az: 'A', en: '  ' }, 'tr')).toBe('A');
  });
  it('tolerates junk JSON', () => {
    expect(pickLocalized(null, 'az')).toBeNull();
    expect(pickLocalized('x', 'az')).toBeNull();
    expect(pickLocalized({ az: 5 }, 'az')).toBeNull();
  });
});

describe('checklistInputSchema', () => {
  it('normalizes a valid checklist', () => {
    const r = parseForm(checklistInputSchema, base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.passportCountryCode).toBe('AZ');
    expect(r.data.intro).toEqual({ en: 'Schengen short stay' });
    expect(r.data.waitlistInfo).toBeNull();
    expect(r.data.appointmentUrl).toBeNull();
    expect(r.data.appointmentProvider).toBeNull();
    expect(r.data.items[0]).toMatchObject({
      label: { az: 'Pasport', en: 'Passport' },
      description: null,
    });
  });

  it('requires an Azerbaijani label for every item', () => {
    const r = parseForm(checklistInputSchema, {
      ...base,
      items: [{ label: { en: 'x' }, required: true }],
    });
    expect(r).toEqual({ ok: false, errors: { items: 'azRequired' } });
  });

  it('requires at least one item and caps the count', () => {
    expect(parseForm(checklistInputSchema, { ...base, items: [] })).toEqual({
      ok: false,
      errors: { items: 'itemsRequired' },
    });
    const many = Array.from({ length: MAX_CHECKLIST_ITEMS + 1 }, () => base.items[0]);
    expect(parseForm(checklistInputSchema, { ...base, items: many })).toEqual({
      ok: false,
      errors: { items: 'tooManyItems' },
    });
  });

  it('only accepts https official links', () => {
    const r = parseForm(checklistInputSchema, {
      ...base,
      sourceUrl: 'http://x.com',
      appointmentUrl: 'javascript:alert(1)',
    });
    expect(r).toEqual({ ok: false, errors: { sourceUrl: 'sourceUrl', appointmentUrl: 'url' } });
  });

  it('rejects same passport and destination and future dates', () => {
    const r = parseForm(checklistInputSchema, {
      ...base,
      destinationCode: 'AZ',
      lastVerifiedAt: '2999-01-01',
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.lastVerifiedAt).toBe('futureDate');
  });
});

describe('parseItemsJson', () => {
  it('parses JSON and returns [] for junk', () => {
    expect(parseItemsJson('[{"a":1}]')).toEqual([{ a: 1 }]);
    expect(parseItemsJson('{oops')).toEqual([]);
    expect(parseItemsJson(undefined)).toEqual([]);
  });
});

describe('summarizeProgress', () => {
  const items = [
    { id: 'a', required: true },
    { id: 'b', required: true },
    { id: 'c', required: false },
  ];
  it('counts required and optional separately', () => {
    expect(summarizeProgress(items, ['a', 'c', 'zzz'])).toEqual({
      done: 2,
      total: 3,
      requiredDone: 1,
      requiredTotal: 2,
      percent: 66,
      ready: false,
    });
  });
  it('is ready when all required items are ticked', () => {
    expect(summarizeProgress(items, ['a', 'b']).ready).toBe(true);
    expect(summarizeProgress([], []).percent).toBe(0);
  });
});
