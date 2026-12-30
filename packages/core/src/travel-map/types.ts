import type { VisaType } from '../visa/types';

/** Continents for the "Regionlar" rows (Natural Earth CONTINENT, see continents.ts). */
export const CONTINENTS = [
  'europe',
  'asia',
  'africa',
  'north_america',
  'south_america',
  'oceania',
] as const;
export type Continent = (typeof CONTINENTS)[number];

/** How a visited country got on the map. */
export const VISIT_SOURCES = ['manual', 'trip', 'country_page'] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export interface VisitedEntry {
  code: string;
  /** Approximate total days, 1–3 650, or null (not counted). */
  days: number | null;
  source: VisitSource;
}

/** One visa rule of the viewer's passport, in the home page's display order. */
export interface MapVisaRule {
  destinationCode: string;
  type: VisaType;
}

/** What the user chose to show on the card and the public page. */
export interface TravelMapOptions {
  days: boolean;
  visaFree: boolean;
  names: boolean;
  name: boolean;
}

export type TravelMapVisibility = 'private' | 'public';
