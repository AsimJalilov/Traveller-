import { notFound } from 'next/navigation';
import { currencySymbol, getMessages, isLocale, regionName } from '@travelapp/i18n';
import { Features } from '@/components/features';
import { Hero } from '@/components/hero';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { displayCurrency } from '@/lib/currency';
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
  const stats = {
    visaFree: all?.filter((d) => d.type === 'visa_free').length ?? 0,
    onArrival: all?.filter((d) => d.type === 'visa_on_arrival').length ?? 0,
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
          currencySymbol={currencySymbol(locale, displayCurrency(user?.currency))}
        />
        <VisaCategoryList
          t={t}
          locale={locale}
          items={all}
          passportName={regionName(locale, passport)}
        />
        <Features t={t} locale={locale} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
