import { notFound } from 'next/navigation';
import { getMessages, isLocale, regionName } from '@travelapp/i18n';
import { DestinationGrid } from '@/components/destination-grid';
import { Features } from '@/components/features';
import { Hero } from '@/components/hero';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { MapSection } from '@/components/map-section';
import { siteUrl } from '@/lib/seo';
import { filterDestinations, getDestinations, parseVisaFilter } from '@/lib/visa';

export const dynamic = 'force-dynamic';

export default async function HomePage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  const filter = parseVisaFilter((await searchParams).visa);
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);

  const user = await getCurrentUser();
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const all = await getDestinations(passport, locale);
  const destinations = all && filterDestinations(all, filter);
  const stats = {
    visaFree:
      all?.filter((d) => d.type === 'visa_free' || d.type === 'visa_on_arrival').length ?? 0,
    easy: all?.filter((d) => d.type === 'evisa' || d.type === 'eta').length ?? 0,
  };

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'TravelApp',
          url: `${siteUrl()}/${locale}`,
          inLanguage: locale,
          description: t.meta.description,
        }}
      />
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main">
        <Hero
          t={t}
          locale={locale}
          stats={stats}
          passport={{
            code: passport,
            name: regionName(locale, passport),
          }}
          origin={user?.homeAirport ?? 'GYD'}
        />
        {all && all.length > 0 && (
          <MapSection
            t={t}
            locale={locale}
            passport={passport}
            destinations={all}
            filter={filter}
          />
        )}
        <DestinationGrid
          t={t}
          locale={locale}
          items={destinations}
          subtitle={t.map.filters[filter]}
        />
        <Features t={t} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
