import { describe, expect, it } from 'vitest';
import { airportLabel, foldSearch, searchAirports } from './search';

const codes = (q: string, locale: 'az' | 'en' | 'ru' | 'tr' = 'az') =>
  searchAirports(q, { locale }).map((g) => [g.city, g.airports.map((a) => a.iata)] as const);

describe('foldSearch', () => {
  it('ignores case, accents, ə and ı', () => {
    expect(foldSearch('Bakı')).toBe('baki');
    expect(foldSearch('İSTANBUL')).toBe('istanbul');
    expect(foldSearch('Gəncə')).toBe('gence');
    expect(foldSearch('Москва')).toBe('москва');
  });
});

describe('searchAirports', () => {
  it('finds Baku by its Azerbaijani, English and Russian names', () => {
    for (const q of ['Bakı', 'baki', 'Baku', 'Баку', 'bak'])
      expect(codes(q)[0]?.[1]).toContain('GYD');
    expect(codes('Bakı')[0]?.[0]).toBe('Bakı');
  });

  it('offers every Istanbul airport to choose from', () => {
    const [first] = codes('istanbul');
    expect(first?.[0]).toBe('İstanbul');
    expect(first?.[1]).toEqual(expect.arrayContaining(['IST', 'SAW']));
  });

  it('finds Casablanca in any spelling and shows the city in the UI language', () => {
    expect(codes('Casablanca')[0]?.[1]).toContain('CMN');
    expect(codes('Kasablanka')[0]?.[1]).toContain('CMN');
    expect(codes('Касабланка', 'ru')[0]?.[0]).toBe('Касабланка');
  });

  it('lists the three Moscow airports', () => {
    expect(codes('Moskva')[0]?.[1]).toEqual(expect.arrayContaining(['SVO', 'VKO', 'DME']));
  });

  it('puts an exact IATA code first', () => {
    expect(codes('SAW')[0]?.[1][0]).toBe('SAW');
    expect(codes('nqz')[0]?.[1]).toContain('NQZ');
  });

  it('matches airport names and country names', () => {
    expect(codes('Sabiha')[0]?.[1]).toContain('SAW');
    const byCountry = searchAirports('Gürcüstan', {
      locale: 'az',
      countryNames: (cc) => (cc === 'GE' ? ['Gürcüstan', 'Georgia', 'Грузия', 'Gürcistan'] : []),
    });
    expect(byCountry.flatMap((g) => g.airports.map((a) => a.iata))).toEqual(
      expect.arrayContaining(['TBS', 'KUT', 'BUS']),
    );
  });

  it('needs two letters and caps the groups', () => {
    expect(searchAirports('b', { locale: 'az' })).toEqual([]);
    expect(searchAirports('san', { locale: 'en' }).length).toBeLessThanOrEqual(8);
    expect(searchAirports('san', { locale: 'en', limit: 3 }).length).toBeLessThanOrEqual(3);
  });

  it('labels a code for the field', () => {
    expect(airportLabel('gyd', 'az')).toMatchObject({ iata: 'GYD', city: 'Bakı' });
    expect(airportLabel('XXX', 'az')).toBeNull();
  });
});
