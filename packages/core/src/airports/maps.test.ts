import { describe, expect, it } from 'vitest';
import { airportDirectionsUrl, googleMapsDirectionsUrl } from './maps';

const centre = (city: string) => `${city} city centre`;

describe('googleMapsDirectionsUrl', () => {
  it('builds the documented directions URL with transit by default', () => {
    const url = new URL(googleMapsDirectionsUrl('Heathrow Airport LHR', 'London city centre'));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect([...url.searchParams.keys()]).toEqual(['api', 'origin', 'destination', 'travelmode']);
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('origin')).toBe('Heathrow Airport LHR');
    expect(url.searchParams.get('destination')).toBe('London city centre');
    expect(url.searchParams.get('travelmode')).toBe('transit');
  });
  it('encodes non-Latin text, ampersands and extra spaces; no key in the URL', () => {
    const raw = googleMapsDirectionsUrl(
      '  Аэропорт  Внуково & Co ',
      'центр города Москва',
      'driving',
    );
    expect(raw).not.toMatch(/key=/);
    expect(raw).not.toMatch(/\s/);
    const url = new URL(raw);
    expect(url.searchParams.get('origin')).toBe('Аэропорт Внуково & Co');
    expect(url.searchParams.get('destination')).toBe('центр города Москва');
    expect(url.searchParams.get('travelmode')).toBe('driving');
  });
});

describe('airportDirectionsUrl', () => {
  it('goes from "{name} {code}" to the localized city centre', () => {
    const raw = airportDirectionsUrl({
      code: 'MAD',
      name: 'Madrid Barajas hava limanı',
      city: 'Madrid',
      centre: (c) => `${c} şəhər mərkəzi`,
    });
    const url = new URL(raw ?? '');
    expect(url.searchParams.get('origin')).toBe('Madrid Barajas hava limanı MAD');
    expect(url.searchParams.get('destination')).toBe('Madrid şəhər mərkəzi');
    expect(url.searchParams.get('travelmode')).toBe('transit');
  });
  it('does not repeat a code already in the name; a code inside a word is not a match', () => {
    const a = new URL(
      airportDirectionsUrl({ code: 'gyd', name: 'Airport (GYD)', city: 'Baku', centre }) ?? '',
    );
    expect(a.searchParams.get('origin')).toBe('Airport (GYD)');
    const b = new URL(
      airportDirectionsUrl({ code: 'LIN', name: 'Milan Linate Airport', city: 'Milan', centre }) ??
        '',
    );
    expect(b.searchParams.get('origin')).toBe('Milan Linate Airport LIN');
  });
  it('no link without a city or with a bad code', () => {
    expect(airportDirectionsUrl({ code: 'MAD', name: 'X', city: null, centre })).toBeNull();
    expect(airportDirectionsUrl({ code: 'MAD', name: 'X', city: '  ', centre })).toBeNull();
    expect(airportDirectionsUrl({ code: 'M1', name: 'X', city: 'Madrid', centre })).toBeNull();
  });
});
