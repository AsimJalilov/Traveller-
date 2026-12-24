import type { Metadata } from 'next';
import { DEFAULT_LOCALE, LOCALES, LOCALE_OG, type Locale } from '@travelapp/i18n';

export function siteUrl(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (
    process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : 'http://localhost:3000')
  ).replace(/\/$/, '');
}

/** Test deploys (SITE_NOINDEX=1) ask search engines to stay away. */
export function noIndex(): boolean {
  return process.env.SITE_NOINDEX === '1';
}

/** hreflang alternates for a locale-independent path, e.g. "/profile" or "" for home. */
export function localeAlternates(locale: Locale, path = ''): Metadata['alternates'] {
  return {
    canonical: `/${locale}${path}`,
    languages: {
      ...Object.fromEntries(LOCALES.map((l) => [l, `/${l}${path}`])),
      'x-default': `/${DEFAULT_LOCALE}${path}`,
    },
  };
}

export function pageMetadata(
  locale: Locale,
  {
    title,
    description,
    path = '',
    index = true,
  }: { title: string; description?: string; path?: string; index?: boolean },
): Metadata {
  return {
    title,
    description,
    alternates: localeAlternates(locale, path),
    openGraph: {
      title,
      description,
      locale: LOCALE_OG[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => LOCALE_OG[l]),
      siteName: 'TravelApp',
      type: 'website',
      // Child pages replace the openGraph object, so the shared preview image is set here.
      images: [{ url: `/${locale}/opengraph-image`, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description },
    robots: index ? undefined : { index: false, follow: false },
  };
}
