import 'server-only';
import { TravelMapError } from '@travelapp/db';
import { apiError } from '@/lib/api';
import { siteUrl } from '@/lib/seo';
import type { TravelMapPageData } from './data';
import { travelMapEnabled } from './flag';

/** 404 when the kill switch is off (identical for every route). */
export const travelMapOff = () => (travelMapEnabled() ? null : apiError('not_found', 404));

const STATUS: Record<string, number> = {
  country_unknown: 400,
  home_country: 400,
  days_invalid: 400,
  not_found: 404,
  trip_not_ended: 409,
  already_answered: 409,
  not_marked: 409,
};

/** Maps repository errors to `{ error: code }`; rethrows anything else. */
export function travelMapErrorResponse(e: unknown) {
  if (e instanceof TravelMapError) return apiError(e.code, STATUS[e.code] ?? 400);
  throw e;
}

export const publicUrl = (locale: string, publicId: string | null) =>
  publicId ? `${siteUrl()}/${locale}/map/${publicId}` : null;

/** GET /api/v1/travel-map body (stats are computed on read; nothing derived is stored). */
export function travelMapJson(d: TravelMapPageData, locale: string) {
  const regionOf = new Map(d.countries.map((c) => [c.code, c.region]));
  return {
    passport: d.passport,
    visited: d.visited,
    stats: {
      countries: d.stats.countries,
      days: d.stats.days,
      daysMissing: d.stats.daysMissing,
      visaFree: d.stats.visaFree,
      easyEntry: d.stats.easyEntry,
      regions: d.stats.regions,
      nextVisaFree: d.stats.nextVisaFree.map((code) => ({
        code,
        slug: d.countries.find((c) => c.code === code)?.slug ?? code.toLowerCase(),
      })),
    },
    notOnMap: d.notOnMap,
    suggestions: d.suggestions,
    settings: {
      visibility: d.settings.visibility,
      options: d.settings.options,
      publicUrl: d.settings.visibility === 'public' ? publicUrl(locale, d.settings.publicId) : null,
      hasLink: d.settings.publicId !== null,
    },
    // Picker: every country with its region; the home country is shown but not markable.
    countries: d.countries.map((c) => ({
      code: c.code,
      slug: c.slug,
      region: regionOf.get(c.code) ?? null,
      home: c.code === d.passport,
    })),
  };
}
