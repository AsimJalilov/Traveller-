import 'server-only';
import { cache } from 'react';
import {
  continentOf,
  isoDay,
  publicView,
  travelMapStats,
  tripSuggestions,
  type MapVisaRule,
  type PublicMapView,
  type TravelMapStats,
  type TripSuggestion,
  type VisitedEntry,
} from '@travelapp/core';
import { getPrisma, travelMapRepo, type MapSettings, type PublicMapOwner } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';
import { getDestinations } from '@/lib/visa';
import worldMap from '@/lib/world-map.json';

/** Every country of our table: code, slug, flag (picker, rows, links). */
export const mapCountries = cache(async () =>
  (
    await getPrisma().country.findMany({
      select: { code: true, slug: true, flagEmoji: true },
      orderBy: { code: 'asc' },
    })
  ).map((c) => ({
    code: c.code,
    slug: c.slug,
    flag: c.flagEmoji ?? '',
    region: continentOf(c.code),
  })),
);

export type MapCountry = Awaited<ReturnType<typeof mapCountries>>[number];

const SHAPES = new Set(Object.keys(worldMap.shapes));
export const hasShape = (code: string) => SHAPES.has(code);

async function passportRules(passport: string | null, locale: Locale): Promise<MapVisaRule[]> {
  if (!passport) return [];
  // Same source and order as the home page's visa groups (owner rules override the import).
  const destinations = (await getDestinations(passport, locale)) ?? [];
  return destinations.map((d) => ({ destinationCode: d.code, type: d.type }));
}

export interface TravelMapPageData {
  passport: string | null;
  visited: VisitedEntry[];
  stats: TravelMapStats;
  suggestions: TripSuggestion[];
  settings: MapSettings;
  countries: MapCountry[];
  /** Marked countries without a shape at 1:110m (listed under the map). */
  notOnMap: string[];
}

/** Everything the travel map page / GET /api/v1/travel-map shows for the signed-in user. */
export async function travelMapData(
  user: { id: string; passports: { countryCode: string }[] },
  locale: Locale,
): Promise<TravelMapPageData> {
  const db = getPrisma();
  const passport = user.passports[0]?.countryCode ?? null;
  const [visited, countries, settings, trips, rules] = await Promise.all([
    travelMapRepo.listVisited(db, user.id),
    mapCountries(),
    travelMapRepo.getSettings(db, user.id),
    travelMapRepo.unansweredTrips(db, user.id),
    passportRules(passport, locale),
  ]);
  const stats = travelMapStats({
    visited,
    rules,
    passportCode: passport,
    countries: countries.map((c) => c.code),
  });
  const codes = new Set(stats.codes);
  return {
    passport,
    visited: visited
      .filter((v) => codes.has(v.code))
      .map(({ code, days, source }) => ({ code, days, source })),
    stats,
    suggestions: tripSuggestions(trips, codes, isoDay(new Date()), passport),
    settings,
    countries,
    notOnMap: stats.codes.filter((c) => !hasShape(c)),
  };
}

/** The opted-in view of a map (public page, card): only the fields the owner chose. */
export async function mapView(
  owner: Pick<PublicMapOwner, 'userId' | 'displayName' | 'passportCode' | 'options'>,
  locale: Locale,
): Promise<PublicMapView> {
  const db = getPrisma();
  const [visited, countries, rules] = await Promise.all([
    travelMapRepo.listVisited(db, owner.userId),
    mapCountries(),
    passportRules(owner.passportCode, locale),
  ]);
  const stats = travelMapStats({
    visited,
    rules,
    passportCode: owner.passportCode,
    countries: countries.map((c) => c.code),
  });
  return publicView(stats, owner.options, owner);
}
