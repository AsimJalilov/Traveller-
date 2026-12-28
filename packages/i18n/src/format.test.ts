import { describe, expect, it } from 'vitest';
import {
  languageName,
  format,
  formatDate,
  formatDaysAgo,
  formatTimeAgo,
  formatMoney,
  negotiateLocale,
  plural,
  regionName,
  switchLocalePath,
} from './index';

describe('format', () => {
  it('replaces placeholders and keeps unknown ones', () => {
    expect(format('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });
});

describe('plural', () => {
  const ru = {
    one: 'До {count} дня',
    few: 'До {count} дней',
    many: 'До {count} дней',
    other: 'До {count} дня',
  };
  it.each([
    [1, 'До 1 дня'],
    [2, 'До 2 дней'],
    [5, 'До 5 дней'],
    [21, 'До 21 дня'],
  ])('ru %i → %s', (n, expected) => expect(plural('ru', ru, n)).toBe(expected));

  it('en singular vs plural', () => {
    const en = { one: 'Up to {count} day', other: 'Up to {count} days' };
    expect(plural('en', en, 1)).toBe('Up to 1 day');
    expect(plural('en', en, 90)).toBe('Up to 90 days');
  });

  it('formats large counts with locale separators', () => {
    expect(plural('en', { other: '{count} x' }, 1500)).toBe('1,500 x');
  });
});

describe('formatMoney', () => {
  it('formats minor units per locale', () => {
    expect(formatMoney('en', 49900, 'USD')).toBe('$499');
    expect(formatMoney('en', 1250, 'USD')).toBe('$12.50');
    expect(formatMoney('az', 50000, 'AZN')).toMatch(/500/);
  });
});

describe('formatDate / formatDaysAgo / regionName', () => {
  const d = new Date('2026-12-11T00:00:00Z');
  it.each([
    ['en', 'December 11, 2026'],
    ['ru', '11 декабря 2026 г.'],
    ['tr', '11 Aralık 2026'],
  ] as const)('%s date', (l, expected) => expect(formatDate(l, d)).toBe(expected));

  it('az date contains the Azerbaijani month name', () => {
    expect(formatDate('az', d)).toMatch(/dekabr/);
  });

  it('relative days', () => {
    expect(formatDaysAgo('en', 0)).toBe('today');
    expect(formatDaysAgo('en', 3)).toBe('3 days ago');
    expect(formatDaysAgo('ru', 5)).toBe('5 дней назад');
  });

  it('region names', () => {
    expect(regionName('az', 'GE')).toBe('Gürcüstan');
    expect(regionName('en', 'TR')).toBe('Türkiye');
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

describe('switchLocalePath', () => {
  it.each([
    ['/az/profile', 'ru', '/ru/profile'],
    ['/az', 'en', '/en'],
    ['/', 'tr', '/tr'],
    ['/country/georgia', 'az', '/az/country/georgia'],
  ] as const)('%s + %s → %s', (path, l, expected) =>
    expect(switchLocalePath(path, l)).toBe(expected),
  );
});

describe('formatTimeAgo', () => {
  const now = new Date('2027-01-04T12:00:00Z');
  it('uses minutes, hours, then days', () => {
    expect(formatTimeAgo('en', new Date('2027-01-04T11:55:00Z'), now)).toBe('5 minutes ago');
    expect(formatTimeAgo('en', new Date('2027-01-04T09:00:00Z'), now)).toBe('3 hours ago');
    expect(formatTimeAgo('en', new Date('2027-01-03T10:00:00Z'), now)).toBe('yesterday');
    expect(formatTimeAgo('ru', new Date('2027-01-04T11:58:00Z'), now)).toBe('2 минуты назад');
  });
});

describe('built-in names', () => {
  it('names countries without Intl.DisplayNames', () => {
    const intl = Intl as { DisplayNames?: typeof Intl.DisplayNames };
    const original = intl.DisplayNames;
    delete intl.DisplayNames; // as on Hermes
    try {
      expect(regionName('az', 'KG')).toBe('Qırğızıstan');
      expect(regionName('ru', 'az')).toBe('Азербайджан');
      expect(regionName('en', 'XX')).toBe('XX');
    } finally {
      intl.DisplayNames = original;
    }
  });
  it('translates guide languages typed in English or as codes', () => {
    expect(languageName('az', 'Georgian')).toBe('Gürcü');
    expect(languageName('tr', 'ka')).toBe('Gürcüce');
    expect(languageName('ru', 'Turkish, English')).toBe('Турецкий, Английский');
    expect(languageName('en', 'Local dialect')).toBe('Local dialect');
  });
});

describe('formatDateRange', () => {
  it('uses the locale range format', async () => {
    const { formatDateRange } = await import('./format');
    const a = new Date('2027-01-01T00:00:00Z');
    const b = new Date('2027-01-03T00:00:00Z');
    expect(formatDateRange('en', a, b).replace(/\s/g, ' ')).toBe('Jan 1 – 3');
    expect(formatDateRange('az', a, b).replace(/\s/g, ' ')).toBe('1–3 yan');
    expect(formatDateRange('ru', a, b).replace(/\s/g, ' ')).toBe('1–3 янв.');
  });
});

describe('amountFrom (Azerbaijani ablative)', () => {
  it('uses the vowel harmony of the spoken currency name', async () => {
    const { amountFrom, azAblative } = await import('./format');
    expect(amountFrom('az', '420 ₼', 'AZN')).toBe('420 ₼-dan');
    expect(amountFrom('az', '420 $', 'USD')).toBe('420 $-dan');
    expect(amountFrom('az', '420 €', 'EUR')).toBe('420 €-dan');
    expect(amountFrom('az', '420 ₾', 'GEL')).toBe('420 ₾-dən');
    expect(amountFrom('az', '420 ₺', 'TRY')).toBe('420 ₺-dən');
    expect(amountFrom('en', '$420', 'USD')).toBe('$420');
    expect(azAblative('gün')).toBe('-dən');
  });
});
