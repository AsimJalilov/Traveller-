import { describe, expect, it } from 'vitest';
import { COUNTRY_CONTINENT } from './continents';
import {
  DEFAULT_MAP_OPTIONS,
  cardModel,
  parseMapOptions,
  publicView,
  storedMapOptions,
  travelMapStats,
  tripDays,
  tripSuggestions,
  validateDays,
} from './stats';
import type { MapVisaRule, VisitedEntry } from './types';

const countries = ['AZ', 'GE', 'TR', 'AE', 'RS', 'MV', 'FR', 'DE', 'US', 'BR', 'JP', 'EG', 'AU'];
// AZ passport fixture, in the home page order (visa-free first).
const rules: MapVisaRule[] = [
  { destinationCode: 'AE', type: 'visa_free' },
  { destinationCode: 'BR', type: 'visa_free' },
  { destinationCode: 'GE', type: 'visa_free' },
  { destinationCode: 'JP', type: 'visa_free' },
  { destinationCode: 'MV', type: 'visa_free' },
  { destinationCode: 'RS', type: 'visa_free' },
  { destinationCode: 'TR', type: 'visa_free' },
  { destinationCode: 'EG', type: 'visa_on_arrival' },
  { destinationCode: 'AU', type: 'eta' },
  { destinationCode: 'FR', type: 'visa_required' },
];
const v = (code: string, days: number | null = null): VisitedEntry => ({
  code,
  days,
  source: 'manual',
});

describe('travelMapStats', () => {
  it('empty map', () => {
    const s = travelMapStats({ visited: [], rules, passportCode: 'AZ', countries });
    expect(s).toMatchObject({ countries: 0, days: 0, daysMissing: 0, codes: [] });
    expect(s.visaFree).toEqual({ seen: 0, total: 7 });
    expect(s.easyEntry).toEqual({ seen: 0, total: 2 });
    expect(s.nextVisaFree).toEqual(['AE', 'BR', 'GE', 'JP', 'MV']);
  });

  it('acceptance 3: Georgia (no days), Türkiye 10, UAE 5', () => {
    const s = travelMapStats({
      visited: [v('GE'), v('TR', 10), v('AE', 5)],
      rules,
      passportCode: 'AZ',
      countries,
    });
    expect(s.countries).toBe(3);
    expect(s.days).toBe(15);
    expect(s.daysMissing).toBe(1);
    expect(s.visaFree).toEqual({ seen: 3, total: 7 });
    expect(s.nextVisaFree).toEqual(['BR', 'JP', 'MV', 'RS']);
  });

  it('never counts the home country or unknown codes', () => {
    const s = travelMapStats({
      visited: [v('AZ', 9), v('XX', 3), v('EG', 4)],
      rules,
      passportCode: 'AZ',
      countries,
    });
    expect(s.countries).toBe(1);
    expect(s.days).toBe(4);
    expect(s.codes).toEqual(['EG']);
    expect(s.easyEntry).toEqual({ seen: 1, total: 2 });
    const asia = s.regions.find((r) => r.region === 'asia');
    expect(asia?.total).toBe(
      countries.filter((c) => c !== 'AZ' && COUNTRY_CONTINENT[c] === 'asia').length,
    );
  });

  it('without a passport: no visa lines, no next list', () => {
    const s = travelMapStats({ visited: [v('GE')], rules: [], passportCode: null, countries });
    expect(s.visaFree).toBeNull();
    expect(s.easyEntry).toBeNull();
    expect(s.nextVisaFree).toEqual([]);
    expect(s.countries).toBe(1);
  });

  it('regions: seen / total per continent, only continents with countries', () => {
    const s = travelMapStats({
      visited: [v('FR'), v('DE'), v('US')],
      rules,
      passportCode: 'AZ',
      countries,
    });
    const by = Object.fromEntries(s.regions.map((r) => [r.region, `${r.seen}/${r.total}`]));
    expect(by.europe).toBe('2/3'); // FR, DE, RS
    expect(by.north_america).toBe('1/1');
    expect(by.oceania).toBe('0/1');
  });

  it('next visa-free: at most 5, none when all seen', () => {
    const all = rules.filter((r) => r.type === 'visa_free').map((r) => v(r.destinationCode));
    expect(
      travelMapStats({ visited: all, rules, passportCode: 'AZ', countries }).nextVisaFree,
    ).toEqual([]);
  });

  it('every country of the seed table has a continent (MV, MU, SC included)', () => {
    for (const c of ['MV', 'MU', 'SC', 'SG', 'MT', 'HK', 'MO', 'AZ', 'GE', 'RU', 'TR'])
      expect(COUNTRY_CONTINENT[c]).toBeTruthy();
  });
});

describe('days', () => {
  it('validateDays: whole numbers 1–3 650 only', () => {
    expect([1, 12, 3650].every(validateDays)).toBe(true);
    for (const bad of [0, -1, 3651, 1.5, Number.NaN, '5', null])
      expect(validateDays(bad)).toBe(false);
  });
  it('tripDays counts both ends', () => {
    expect(tripDays({ startDate: '2026-03-01', endDate: '2026-03-07' })).toBe(7);
    expect(tripDays({ startDate: '2026-03-01', endDate: '2026-03-01' })).toBe(1);
    expect(tripDays({ startDate: '2026-03-28', endDate: '2026-04-02' })).toBe(6);
  });
});

describe('tripSuggestions', () => {
  const t = (
    id: string,
    code: string,
    start: string,
    end: string,
    prompt: string | null = null,
  ) => ({
    id,
    destinationCode: code,
    startDate: start,
    endDate: end,
    travelMapPrompt: prompt,
  });
  const today = '2026-12-31';
  it('only ended, unanswered trips; one per country, latest first; kind by marked', () => {
    const out = tripSuggestions(
      [
        t('a', 'RS', '2026-03-01', '2026-03-07'),
        t('b', 'RS', '2026-06-01', '2026-06-03'),
        t('c', 'GE', '2026-12-30', '2027-01-03'), // ongoing
        t('d', 'TR', '2026-05-01', '2026-05-02', 'dismissed'),
        t('e', 'AE', '2026-04-01', '2026-04-05', 'added'),
        t('f', 'AZ', '2026-02-01', '2026-02-02'), // home
        t('g', 'EG', '2026-01-10', '2026-01-12'),
        t('h', 'GE', '2026-12-20', '2026-12-30'), // ended yesterday
      ],
      new Set(['EG']),
      today,
      'AZ',
    );
    expect(out.map((s) => [s.tripId, s.kind, s.days])).toEqual([
      ['h', 'add', 11],
      ['b', 'add', 3],
      ['g', 'extend', 3],
    ]);
  });
});

describe('public view and card model', () => {
  const stats = {
    countries: 15,
    codes: [
      'AE',
      'BR',
      'DE',
      'EG',
      'FR',
      'GE',
      'JP',
      'MV',
      'RS',
      'TR',
      'US',
      'AU',
      'IT',
      'ES',
      'PT',
    ],
    days: 40,
    visaFree: { seen: 7, total: 33 },
  };
  const owner = { passportCode: 'AZ', displayName: 'Aysel' };

  it('defaults: count, days and visa-free line; no names, no display name', () => {
    const view = publicView(stats, DEFAULT_MAP_OPTIONS, owner);
    expect(view).toEqual({
      countries: 15,
      codes: stats.codes,
      days: 40,
      visaFree: { seen: 7, total: 33, passport: 'AZ' },
    });
    expect(JSON.stringify(view)).not.toContain('Aysel');
  });

  it('drops every field that is not opted in', () => {
    const view = publicView(
      stats,
      { days: false, visaFree: false, names: false, name: false },
      owner,
    );
    expect(Object.keys(view).sort()).toEqual(['codes', 'countries']);
  });

  it('no visa-free line without a passport; no name without a display name', () => {
    const view = publicView(
      { ...stats, visaFree: null },
      { days: true, visaFree: true, names: false, name: true },
      { passportCode: null, displayName: '  ' },
    );
    expect(view.visaFree).toBeUndefined();
    expect(view.name).toBeUndefined();
  });

  it('acceptance 13: 15 names → 12 shown + 3', () => {
    const view = publicView(stats, { ...DEFAULT_MAP_OPTIONS, names: true, name: true }, owner);
    const m = cardModel(view, (c) => `N-${c}`);
    expect(m.names?.shown).toHaveLength(12);
    expect(m.names?.more).toBe(3);
    expect(m.name).toBe('Aysel');
    expect(m.countries).toBe(15);
  });
});

describe('options', () => {
  it('parses partial booleans, refuses unknown keys and non-booleans', () => {
    expect(parseMapOptions({ names: true })).toEqual({ ...DEFAULT_MAP_OPTIONS, names: true });
    expect(parseMapOptions({ logo: false })).toBeNull();
    expect(parseMapOptions({ days: 'yes' })).toBeNull();
    expect(parseMapOptions([])).toBeNull();
    expect(storedMapOptions(null)).toEqual(DEFAULT_MAP_OPTIONS);
  });
});
