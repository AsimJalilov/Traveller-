import type { MetadataRoute } from 'next';
import { LOCALES } from '@travelapp/i18n';
import { listChecklistSlugs } from '@/lib/checklist';
import { listIndexableCountrySlugs } from '@/lib/country';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const paths = [
    '',
    '/search',
    '/compensation',
    '/visa',
    '/privacy',
    ...(await listIndexableCountrySlugs()).map((slug) => `/country/${slug}`),
    ...(await listChecklistSlugs()).map((slug) => `/visa/${slug}`),
  ];
  return paths.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: `${base}/${locale}${path}`,
      changeFrequency: path ? ('weekly' as const) : ('daily' as const),
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${base}/${l}${path}`])) },
    })),
  );
}
