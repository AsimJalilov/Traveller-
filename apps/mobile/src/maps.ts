/**
 * "Google Maps-də yol göstər" for the app: the same plain directions link the web builds
 * (`airportDirectionsUrl` in @travelapp/core, which the app does not bundle). No API key, nothing
 * fetched or stored; the phone opens Google Maps or the browser.
 */
const BASE = 'https://www.google.com/maps/dir/';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** `https://www.google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=transit` */
export function googleMapsDirectionsUrl(origin: string, destination: string): string {
  const q = [
    ['api', '1'],
    ['origin', clean(origin)],
    ['destination', clean(destination)],
    ['travelmode', 'transit'],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v ?? '')}`)
    .join('&');
  return `${BASE}?${q}`;
}

/** Airport ("{name} {code}") → localized city centre by public transport; null without a city. */
export function airportDirectionsUrl(a: {
  code: string;
  name: string;
  city: string | null;
  centre: (city: string) => string;
}): string | null {
  const code = a.code.trim().toUpperCase();
  const city = a.city ? clean(a.city) : '';
  if (!/^[A-Z]{3}$/.test(code) || !city) return null;
  const name = clean(a.name);
  const origin = new RegExp(`\\b${code}\\b`).test(name) ? name : `${name} ${code}`;
  return googleMapsDirectionsUrl(origin, a.centre(city));
}
