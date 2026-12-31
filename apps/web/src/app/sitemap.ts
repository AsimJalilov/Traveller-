import type { MetadataRoute } from 'next';
import { LOCALES } from '@travelapp/i18n';
import { listChecklistSlugs } from '@/lib/checklist';
import { listIndexableCountrySlugs } from '@/lib/country';
import { siteUrl } from '@/lib/seo';
import { airportRepo, getPrisma, holidayRepo, travelTipRepo } from '@travelapp/db';
import { holidaysEnabled } from '@/lib/holidays';
import { TIPS_INDEX_MIN } from '@/lib/travel-tips';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';
import { transitEnabled } from '@/lib/transit';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const paths = [
    '',
    '/search',
    '/compensation',
    '/visa',
    ...(transitEnabled() ? ['/transit'] : []),
    '/privacy',
    // Bayram təqvimi: the list and published periods only (drafts never).
    ...(holidaysEnabled()
      ? [
          '/holidays',
          ...(await holidayRepo.publishedPeriods(getPrisma()).catch(() => [])).map(
            (p) => `/holidays/${p.id}`,
          ),
        ]
      : []),
    ...(await listIndexableCountrySlugs()).map((slug) => `/country/${slug}`),
    // Country tips pages only from 3 published tips (thin pages stay out).
    ...(travelTipsEnabled() ? await tipCountryPaths() : []),
    ...(await listChecklistSlugs()).map((slug) => `/visa/${slug}`),
    // Published airport guides only (drafts stay out of the sitemap).
    ...(await airportRepo.publishedAirportList(getPrisma()).catch(() => [])).map(
      (a) => `/airport/${a.code.toLowerCase()}`,
    ),
  ];
  return paths.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: `${base}/${locale}${path}`,
      changeFrequency: path ? ('weekly' as const) : ('daily' as const),
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${base}/${l}${path}`])) },
    })),
  );
}

async function tipCountryPaths(): Promise<string[]> {
  try {
    const codes = new Set(await travelTipRepo.countriesWithTips(getPrisma(), TIPS_INDEX_MIN));
    const rows = await getPrisma().country.findMany({
      where: { code: { in: [...codes] } },
      select: { slug: true },
    });
    return rows.map((r) => `/country/${r.slug}/tips`);
  } catch {
    return [];
  }
}
