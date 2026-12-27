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

/** Origin "{name} {code}" (code not repeated) and the localized centre; null without a city. */
export function airportMapsEndpoints(a: {
  code: string;
  name: string;
  city: string | null;
  centre: (city: string) => string;
}): { origin: string; destination: string } | null {
  const code = a.code.trim().toUpperCase();
  const city = a.city ? clean(a.city) : '';
  if (!/^[A-Z]{3}$/.test(code) || !city) return null;
  const name = clean(a.name);
  const origin = new RegExp(`\\b${code}\\b`).test(name) ? name : `${name} ${code}`;
  return { origin, destination: clean(a.centre(city)) };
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
  const ends = airportMapsEndpoints(a);
  return ends ? googleMapsDirectionsUrl(ends.origin, ends.destination, 'transit') : null;
}

/**
 * The free Google Maps Embed API (directions mode), shown in an iframe only after the user asks
 * for the map. The key is a browser key (NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY) that must be
 * HTTP-referrer restricted and limited to the Maps Embed API; nothing is fetched by our server.
 * https://developers.google.com/maps/documentation/embed/embedding-map#directions_mode
 */
export const GOOGLE_MAPS_EMBED_DIRECTIONS_BASE = 'https://www.google.com/maps/embed/v1/directions';

export type EmbedTravelMode = 'transit' | 'driving' | 'walking' | 'bicycling' | 'flying';

/** `https://www.google.com/maps/embed/v1/directions?key=…&origin=…&destination=…&mode=…&language=…`; null without a key. */
export function googleMapsEmbedDirectionsUrl(o: {
  key: string | null | undefined;
  origin: string;
  destination: string;
  mode?: EmbedTravelMode;
  language?: string | null;
}): string | null {
  const key = o.key?.trim();
  const origin = clean(o.origin);
  const destination = clean(o.destination);
  if (!key || !origin || !destination) return null;
  const p = new URLSearchParams({ key, origin, destination, mode: o.mode ?? 'transit' });
  const language = o.language?.trim();
  if (language) p.set('language', language);
  return `${GOOGLE_MAPS_EMBED_DIRECTIONS_BASE}?${p.toString()}`;
}

/** The embed map for the same pair as `airportDirectionsUrl`; null without a key or a city. */
export function airportEmbedUrl(a: {
  key: string | null | undefined;
  code: string;
  name: string;
  city: string | null;
  centre: (city: string) => string;
  language: string;
}): string | null {
  const ends = airportMapsEndpoints(a);
  return ends
    ? googleMapsEmbedDirectionsUrl({ key: a.key, ...ends, mode: 'transit', language: a.language })
    : null;
}
