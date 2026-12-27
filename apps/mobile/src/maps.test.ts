import { describe, expect, it } from 'vitest';
import { airportDirectionsUrl, googleMapsDirectionsUrl } from './maps';
import { MESSAGES, format } from './i18n-core';

describe('mobile Google Maps directions link', () => {
  it('builds api=1 origin / destination / transit, encoded, without a key', () => {
    const raw = googleMapsDirectionsUrl('Аэропорт  Внуково VKO', 'центр города Москва & co');
    expect(raw.startsWith('https://www.google.com/maps/dir/?api=1&origin=')).toBe(true);
    expect(raw).not.toMatch(/key=|\s/);
    const url = new URL(raw);
    expect(url.searchParams.get('origin')).toBe('Аэропорт Внуково VKO');
    expect(url.searchParams.get('destination')).toBe('центр города Москва & co');
    expect(url.searchParams.get('travelmode')).toBe('transit');
  });
  it('matches the web link for an airport card in each language', () => {
    for (const l of ['az', 'en', 'ru', 'tr'] as const) {
      const g = MESSAGES[l].airportGuide;
      const raw = airportDirectionsUrl({
        code: 'LGW',
        name: 'Gatwick',
        city: 'London',
        centre: (city) => format(g.mapsCentre, { city }),
      });
      const url = new URL(raw ?? '');
      expect(url.searchParams.get('origin')).toBe('Gatwick LGW');
      expect(url.searchParams.get('destination')).toContain('London');
      expect(g.mapsDirections).toBeTruthy();
    }
    expect(
      airportDirectionsUrl({ code: 'LGW', name: 'Gatwick', city: null, centre: (c) => c }),
    ).toBeNull();
  });
});
