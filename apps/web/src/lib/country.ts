import 'server-only';
import { cache } from 'react';
import { countries as seedCountries, getPrisma } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';

export interface CountryInfo {
  code: string;
  slug: string;
  flag: string;
  region: string;
}

export const getCountryBySlug = cache(async (slug: string): Promise<CountryInfo | null> => {
  const normalized = slug.toLowerCase();
  try {
    const c = await getPrisma().country.findUnique({ where: { slug: normalized } });
    return c ? { code: c.code, slug: c.slug, flag: c.flagEmoji ?? '', region: c.region } : null;
  } catch (error) {
    console.warn('[country] DB unavailable, using fixtures', error);
    const c = seedCountries.find((x) => x.slug === normalized);
    return c ? { code: c.code, slug: c.slug, flag: c.flagEmoji, region: c.region } : null;
  }
});

export interface GuideView {
  currency: string;
  avgDailyBudget: number;
  safety: number;
  language: string;
  plugType: string;
  tips: string[];
  lastVerifiedAt: Date;
  sourceUrl: string;
}

export const getGuide = cache(
  async (countryCode: string, locale: Locale): Promise<GuideView | null> => {
    try {
      const g = await getPrisma().countryGuide.findUnique({ where: { countryCode } });
      if (!g) return null;
      return {
        currency: g.currency,
        avgDailyBudget: g.avgDailyBudget,
        safety: g.safety,
        language: g.language,
        plugType: g.plugType,
        tips: pickTips(g.tips, locale),
        lastVerifiedAt: g.lastVerifiedAt,
        sourceUrl: g.sourceUrl,
      };
    } catch (error) {
      console.error('[country] failed to load guide', error);
      return null;
    }
  },
);

/** Tips in the user's language; falls back to English, then Azerbaijani. */
export function pickTips(raw: unknown, locale: Locale): string[] {
  const tips = (raw ?? {}) as Partial<Record<Locale, unknown>>;
  for (const l of [locale, 'en', 'az'] as const) {
    const v = tips[l];
    if (Array.isArray(v) && v.length > 0)
      return v.filter((x): x is string => typeof x === 'string');
  }
  return [];
}

/** Countries worth indexing: those with any visa rule or guide. */
export async function listIndexableCountrySlugs(): Promise<string[]> {
  try {
    const rows = await getPrisma().country.findMany({
      where: { OR: [{ rulesAsDestination: { some: {} } }, { guide: { isNot: null } }] },
      select: { slug: true },
      orderBy: { slug: 'asc' },
    });
    return rows.map((r) => r.slug);
  } catch {
    return [];
  }
}
