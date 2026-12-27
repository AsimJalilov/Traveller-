import 'server-only';

/**
 * Browser key for the free Google Maps Embed API (directions map on airport pages and trip
 * airport cards). Read at request time so it can be set without a rebuild. It ends up in the
 * page (iframe URL), so it must be HTTP-referrer restricted to our domains and API-restricted to
 * the Maps Embed API in Google Cloud. Empty: only the plain "Google Maps-də yol göstər" link.
 */
const EMBED_KEY_ENV = 'NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY';

export function mapsEmbedKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = env[EMBED_KEY_ENV]?.trim();
  return key ? key : null;
}
