import 'server-only';
import {
  createTransitRoutesProvider,
  googleMapsDirectionsUrl,
  liveRouteEndpoints,
  loadLiveRoutes,
  parseRoutesCacheSeconds,
  parseRoutesDailyCap,
  pickLocalized,
  type LiveDrive,
  type LiveRouteDirection,
  type LiveRouteOption,
  type TransitRoutesProvider,
} from '@travelapp/core';
import { airportRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import { counterStore } from '@/lib/rate-limit';
import { getSearchCache } from '@/lib/search/redis';

/** `GET /api/v1/airports/[iata]/routes`: what the "Canlı marşrutlar (Google)" block shows. */
export type LiveRoutesView =
  | {
      status: 'ok' | 'empty';
      source: 'google' | 'mock';
      attribution: 'Google Maps';
      direction: LiveRouteDirection;
      options: LiveRouteOption[];
      drive: LiveDrive | null;
      /** The plain Google Maps directions link for the same pair (localized names). */
      mapsUrl: string | null;
    }
  | { status: 'unavailable' };

const UNAVAILABLE = { status: 'unavailable' } as const;

let providerMemo: { value: TransitRoutesProvider | null } | undefined;

/** The configured provider (null: hidden). A misconfigured choice is logged once and hidden. */
function defaultProvider(): TransitRoutesProvider | null {
  if (!providerMemo) {
    try {
      providerMemo = { value: createTransitRoutesProvider() };
    } catch (e) {
      console.error('[live-routes]', e instanceof Error ? e.message : e);
      providerMemo = { value: null };
    }
  }
  return providerMemo.value;
}

/**
 * Whether the "Canlı marşrutlar" block is shown at all (off by default: only an explicit
 * TRANSIT_ROUTES_PROVIDER turns it on). Pages and the app config use this so nothing about live
 * routes is rendered while it is off.
 */
export function liveRoutesEnabled(): boolean {
  return defaultProvider() !== null;
}

/**
 * Live routes for a published airport, or null when the airport is a draft / unknown (404).
 * Provider errors are thrown (the route answers 502 so the block offers "try again").
 */
export async function airportLiveRoutes(
  code: string,
  o: { locale: Locale; direction: LiveRouteDirection },
  deps: { provider?: TransitRoutesProvider | null } = {},
): Promise<LiveRoutesView | null> {
  const snapshot = await airportRepo.publishedAirport(getPrisma(), code);
  if (!snapshot) return null;
  const provider = 'provider' in deps ? (deps.provider ?? null) : defaultProvider();
  if (!provider) return UNAVAILABLE;
  const centreEn = getMessages('en').airportGuide.mapsCentre;
  const ends = liveRouteEndpoints(snapshot, o.direction, (city) => format(centreEn, { city }));
  if (!ends) return UNAVAILABLE;

  const outcome = await loadLiveRoutes({
    provider,
    query: { ...ends, language: o.locale },
    cache: getSearchCache(),
    cacheSeconds: parseRoutesCacheSeconds(process.env.GOOGLE_ROUTES_CACHE_SECONDS),
    counter: counterStore(),
    dailyCap: parseRoutesDailyCap(process.env.GOOGLE_ROUTES_DAILY_CAP),
  });
  if (outcome.status === 'unavailable') {
    console.warn(`[live-routes] hidden (${outcome.reason})`);
    return UNAVAILABLE;
  }

  // The same localized pair as "Google Maps-də yol göstər" on the card.
  const name = pickLocalized(snapshot.name, o.locale) ?? snapshot.code;
  const city = pickLocalized(snapshot.city, o.locale);
  const airport = new RegExp(`\\b${snapshot.code}\\b`).test(name)
    ? name
    : `${name} ${snapshot.code}`;
  const centre = city ? format(getMessages(o.locale).airportGuide.mapsCentre, { city }) : null;
  const mapsUrl = centre
    ? o.direction === 'to_city'
      ? googleMapsDirectionsUrl(airport, centre, 'transit')
      : googleMapsDirectionsUrl(centre, airport, 'transit')
    : null;

  return {
    status: outcome.status,
    source: provider.name,
    attribution: 'Google Maps',
    direction: o.direction,
    options: outcome.result.options,
    drive: outcome.result.drive,
    mapsUrl,
  };
}
