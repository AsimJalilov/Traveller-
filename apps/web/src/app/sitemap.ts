import type { MetadataRoute } from 'next';
import { LOCALES } from '@travelapp/i18n';
import { siteUrl } from '@/lib/seo';

/** Public, indexable pages only. Country pages are added in Phase 2. */
const PUBLIC_PATHS = [''];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PUBLIC_PATHS.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: `${base}/${locale}${path}`,
      changeFrequency: 'daily' as const,
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${base}/${l}${path}`])) },
    })),
  );
}
