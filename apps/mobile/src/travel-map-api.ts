import type { Api } from './api-core';

/** Səyahət xəritəm client (`/api/v1/travel-map`), signed in only. */
export type Continent =
  'europe' | 'asia' | 'africa' | 'north_america' | 'south_america' | 'oceania';
export const CONTINENTS: readonly Continent[] = [
  'europe',
  'asia',
  'africa',
  'north_america',
  'south_america',
  'oceania',
];

export interface MapOptions {
  days: boolean;
  visaFree: boolean;
  names: boolean;
  name: boolean;
}

export interface MapSettings {
  visibility: 'private' | 'public';
  options: MapOptions;
  publicUrl: string | null;
  hasLink: boolean;
}

export interface TravelMap {
  passport: string | null;
  visited: { code: string; days: number | null; source: string }[];
  stats: {
    countries: number;
    days: number;
    daysMissing: number;
    visaFree: { seen: number; total: number } | null;
    easyEntry: { seen: number; total: number } | null;
    regions: { region: Continent; seen: number; total: number }[];
    nextVisaFree: { code: string; slug: string }[];
  };
  notOnMap: string[];
  suggestions: {
    tripId: string;
    code: string;
    startDate: string;
    days: number;
    kind: 'add' | 'extend';
  }[];
  settings: MapSettings;
  countries: { code: string; slug: string; region: Continent | null; home: boolean }[];
}

export type TripAnswerResult =
  { status: 'added' | 'extended' | 'dismissed' } | { status: 'already_marked'; extendBy: number };

export function cardQuery(format: 'story' | 'square', o: MapOptions, locale: string): string {
  return new URLSearchParams({
    format,
    days: o.days ? '1' : '0',
    visaFree: o.visaFree ? '1' : '0',
    names: o.names ? '1' : '0',
    name: o.name ? '1' : '0',
    locale,
  }).toString();
}

export function createTravelMapApi(api: Api) {
  const call = api.raw;
  const json = (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    auth: true,
  });
  return {
    get: (locale: string) =>
      call<TravelMap>(`/travel-map?${new URLSearchParams({ locale })}`, { auth: true }),
    save: (add: string[], remove: string[], source: 'manual' | 'country_page' = 'manual') =>
      call<{ added: number; removed: number }>(
        '/travel-map/countries',
        json('PUT', { add: add.map((code) => ({ code })), remove, source }),
      ),
    setDays: (code: string, days: number | null) =>
      call<{ code: string; days: number | null }>(
        `/travel-map/countries/${encodeURIComponent(code)}`,
        json('PATCH', { days }),
      ),
    remove: (code: string) =>
      call<{ removed: string }>(`/travel-map/countries/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        auth: true,
      }),
    clearAll: () => call<{ removed: number }>('/travel-map', { method: 'DELETE', auth: true }),
    settings: (
      locale: string,
      patch: { visibility?: 'private' | 'public'; options?: Partial<MapOptions> },
    ) =>
      call<MapSettings>(
        `/travel-map/settings?${new URLSearchParams({ locale })}`,
        json('PATCH', patch),
      ),
    newLink: (locale: string) =>
      call<MapSettings>(`/travel-map/settings/new-link?${new URLSearchParams({ locale })}`, {
        method: 'POST',
        auth: true,
      }),
    answerTrip: (tripId: string, answer: 'add' | 'dismiss' | 'extend') =>
      call<TripAnswerResult>(
        `/trips/${encodeURIComponent(tripId)}/travel-map`,
        json('POST', { answer }),
      ),
    cardUrl: (format: 'story' | 'square', o: MapOptions, locale: string) =>
      api.url(`/travel-map/card.png?${cardQuery(format, o, locale)}`),
    authHeaders: api.authHeaders,
  };
}
