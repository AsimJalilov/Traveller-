import 'server-only';
import { cache } from 'react';
import {
  compareByEase,
  getFreshness,
  matchesVisaFilter,
  type AltEntry,
  type Freshness,
  type VisaFilter,
  type VisaType,
} from '@travelapp/core';
import { countries as seedCountries, createVisaDataProvider, getPrisma } from '@travelapp/db';
import { regionName, type Locale } from '@travelapp/i18n';

/** Filters offered to users (`visa_free_strict` is internal, for weekend trips). */
export type PublicVisaFilter = Exclude<VisaFilter, 'visa_free_strict'>;
export const VISA_FILTERS: PublicVisaFilter[] = ['visa_free', 'easy', 'all'];
export const DEFAULT_VISA_FILTER: PublicVisaFilter = 'easy';

export function parseVisaFilter(value: unknown): PublicVisaFilter {
  return VISA_FILTERS.includes(value as PublicVisaFilter)
    ? (value as PublicVisaFilter)
    : DEFAULT_VISA_FILTER;
}

export interface Destination {
  code: string;
  slug: string;
  name: string;
  flag: string;
  type: VisaType;
  maxStayDays: number | null;
  freshness: Freshness;
  verifiedAt: Date;
  sourceUrl: string;
  evisaUrl: string | null;
  altEntry: AltEntry | null;
}

export const getVisaProvider = cache(() => createVisaDataProvider(getPrisma));
const getProvider = getVisaProvider;

/** slug/flag per country: database first, seed fixtures as fallback (e.g. mock provider without DB). */
const getCountryIndex = cache(async () => {
  const index = new Map(seedCountries.map((c) => [c.code, { slug: c.slug, flag: c.flagEmoji }]));
  try {
    for (const c of await getPrisma().country.findMany({
      select: { code: true, slug: true, flagEmoji: true },
    })) {
      index.set(c.code, { slug: c.slug, flag: c.flagEmoji ?? '' });
    }
  } catch (error) {
    console.warn('[visa] country table unavailable, using fixtures', error);
  }
  return index;
});

/** Every destination with a known rule for this passport, easiest first. Null when the data source is down. */
export const getDestinations = cache(
  async (passport: string, locale: Locale): Promise<Destination[] | null> => {
    try {
      const [rules, index] = await Promise.all([
        getProvider().getRulesForPassport(passport),
        getCountryIndex(),
      ]);
      const now = new Date();
      return rules
        .map((r) => {
          const meta = index.get(r.destinationCode);
          return {
            code: r.destinationCode,
            slug: meta?.slug ?? r.destinationCode.toLowerCase(),
            name: regionName(locale, r.destinationCode),
            flag: meta?.flag ?? '',
            type: r.type,
            maxStayDays: r.maxStayDays,
            freshness: getFreshness(r.lastVerifiedAt, now),
            verifiedAt: r.lastVerifiedAt,
            sourceUrl: r.sourceUrl,
            evisaUrl: r.evisaUrl,
            altEntry: r.altEntry,
          };
        })
        .sort((a, b) => compareByEase(a.type, b.type) || a.name.localeCompare(b.name, locale));
    } catch (error) {
      console.error('[visa] failed to load rules', error);
      return null;
    }
  },
);

export const getVisaRule = cache(async (passport: string, destination: string) => {
  try {
    return await getProvider().getRule(passport, destination);
  } catch (error) {
    console.error('[visa] failed to load rule', error);
    return null;
  }
});

export function filterDestinations(items: Destination[], filter: VisaFilter): Destination[] {
  return items.filter((d) => matchesVisaFilter(d.type, filter));
}
