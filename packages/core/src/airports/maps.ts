/**
 * "Google Maps-də yol göstər": a plain Google Maps directions link (documented URL scheme,
 * https://developers.google.com/maps/documentation/urls/get-started#directions-action). No API
 * key, nothing fetched from Google and nothing stored; the user's browser or Maps app opens it.
 */
export const GOOGLE_MAPS_DIRECTIONS_BASE = 'https://www.google.com/maps/dir/';

export type MapsTravelMode = 'transit' | 'driving' | 'walking' | 'bicycling';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** `https://www.google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=…` */
export function googleMapsDirectionsUrl(
  origin: string,
  destination: string,
  travelmode: MapsTravelMode = 'transit',
): string {
  const p = new URLSearchParams({
    api: '1',
    origin: clean(origin),
    destination: clean(destination),
    travelmode,
  });
  return `${GOOGLE_MAPS_DIRECTIONS_BASE}?${p.toString()}`;
}

/**
 * Directions by public transport from an airport ("{name} {code}") to its city centre
 * (`centre` is the localized "{city} city centre" text). Null without a city name or a valid
 * IATA code, so the card simply shows no link.
 */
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
  return googleMapsDirectionsUrl(origin, a.centre(city), 'transit');
}
