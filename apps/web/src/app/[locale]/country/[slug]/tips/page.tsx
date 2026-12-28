import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import { format, getMessages, isLocale, regionName } from '@travelapp/i18n';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TipsListPage } from '@/components/tips/tips-list-page';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { getCountryBySlug } from '@/lib/country';
import { pageMetadata, siteUrl } from '@/lib/seo';
import { TIPS_INDEX_MIN, hasFilters, parseTipParams, travelTipsEnabled } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<'/[locale]/country/[slug]/tips'>): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const country = await getCountryBySlug(slug);
  if (!country) return {};
  const t = getMessages(locale).tips;
  const name = regionName(locale, country.code);
  const p = parseTipParams(await searchParams, country.code);
  // Indexed only from 3 published tips and without search / filters.
  const count = await travelTipRepo.countPublished(getPrisma(), country.code).catch(() => 0);
  return pageMetadata(locale, {
    title: format(t.countryTitle, { country: name }),
    description: format(t.countryMetaDescription, { country: name }),
    path: `/country/${country.slug}/tips`,
    index: count >= TIPS_INDEX_MIN && !hasFilters(p) && !p.sortParam,
  });
}

export default async function CountryTipsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/country/[slug]/tips'>) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const t = getMessages(locale);
  const [user, passport] = await Promise.all([
    getCurrentUser().catch(() => null),
    getViewerPassport(),
  ]);
  const p = parseTipParams(await searchParams, country.code);
  const name = regionName(locale, country.code);
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t.nav.map, item: `${siteUrl()}/${locale}` },
            {
              '@type': 'ListItem',
              position: 2,
              name,
              item: `${siteUrl()}/${locale}/country/${country.slug}`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: t.tips.title,
              item: `${siteUrl()}/${locale}/country/${country.slug}/tips`,
            },
          ],
        }}
      />
      <SiteHeader locale={locale} t={t} user={user} />
      <TipsListPage
        m={t}
        locale={locale}
        user={user}
        passport={passport}
        p={p}
        country={{ code: country.code, slug: country.slug }}
      />
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
