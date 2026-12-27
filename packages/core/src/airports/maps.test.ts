import { describe, expect, it } from 'vitest';
import {
  airportDirectionsUrl,
  airportEmbedUrl,
  googleMapsDirectionsUrl,
  googleMapsEmbedDirectionsUrl,
} from './maps';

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

describe('googleMapsEmbedDirectionsUrl (free Maps Embed API)', () => {
  it('builds the documented directions embed URL with transit and the language', () => {
    const raw = googleMapsEmbedDirectionsUrl({
      key: ' embed-key ',
      origin: 'Heathrow  Airport LHR',
      destination: 'London city centre',
      language: 'az',
    });
    const url = new URL(raw ?? '');
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/embed/v1/directions');
    expect(url.searchParams.get('key')).toBe('embed-key');
    expect(url.searchParams.get('origin')).toBe('Heathrow Airport LHR');
    expect(url.searchParams.get('destination')).toBe('London city centre');
    expect(url.searchParams.get('mode')).toBe('transit');
    expect(url.searchParams.get('language')).toBe('az');
  });
  it('encodes non-Latin text and ampersands; no language when not given', () => {
    const raw =
      googleMapsEmbedDirectionsUrl({
        key: 'k',
        origin: 'Аэропорт Внуково & Co',
        destination: 'центр',
        mode: 'driving',
      }) ?? '';
    expect(raw).not.toMatch(/\s/);
    const url = new URL(raw);
    expect(url.searchParams.get('origin')).toBe('Аэропорт Внуково & Co');
    expect(url.searchParams.get('mode')).toBe('driving');
    expect(url.searchParams.has('language')).toBe(false);
  });
  it('null without a key or an endpoint', () => {
    for (const key of [undefined, null, '', '   '])
      expect(googleMapsEmbedDirectionsUrl({ key, origin: 'a', destination: 'b' })).toBeNull();
    expect(googleMapsEmbedDirectionsUrl({ key: 'k', origin: ' ', destination: 'b' })).toBeNull();
  });
});

describe('airportEmbedUrl', () => {
  it('uses the same pair as the directions link, in the user language', () => {
    const a = { code: 'MAD', name: 'Madrid Barajas', city: 'Madrid', centre };
    const embed = new URL(airportEmbedUrl({ ...a, key: 'k', language: 'tr' }) ?? '');
    const link = new URL(airportDirectionsUrl(a) ?? '');
    expect(embed.searchParams.get('origin')).toBe(link.searchParams.get('origin'));
    expect(embed.searchParams.get('destination')).toBe(link.searchParams.get('destination'));
    expect(embed.searchParams.get('origin')).toBe('Madrid Barajas MAD');
    expect(embed.searchParams.get('mode')).toBe('transit');
    expect(embed.searchParams.get('language')).toBe('tr');
  });
  it('null without a key, a city or a valid code', () => {
    const a = { code: 'MAD', name: 'X', city: 'Madrid', centre, language: 'az' };
    expect(airportEmbedUrl({ ...a, key: '' })).toBeNull();
    expect(airportEmbedUrl({ ...a, key: 'k', city: null })).toBeNull();
    expect(airportEmbedUrl({ ...a, key: 'k', code: 'M1' })).toBeNull();
  });
});
