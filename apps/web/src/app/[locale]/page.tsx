import { notFound } from 'next/navigation';
import { getMessages, isLocale, regionName } from '@travelapp/i18n';
import { Features } from '@/components/features';
import { Hero } from '@/components/hero';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { VisaCategoryList } from '@/components/visa-category-list';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

export const dynamic = 'force-dynamic';

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);

  const user = await getCurrentUser();
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const all = await getDestinations(passport, locale);
  const newest = all?.reduce<(typeof all)[number] | null>(
    (best, d) => (!best || d.verifiedAt > best.verifiedAt ? d : best),
    null,
  );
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
        <VisaCategoryList
          t={t}
          locale={locale}
          items={all}
          passportName={regionName(locale, passport)}
          source={newest ? { url: newest.sourceUrl, date: newest.verifiedAt } : null}
        />
        <Features t={t} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
