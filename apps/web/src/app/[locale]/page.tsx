import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { currencySymbol, getMessages, isLocale, regionName } from '@travelapp/i18n';
import { Features } from '@/components/features';
import { GuidesHub } from '@/components/guides-hub';
import { Hero } from '@/components/hero';
import { NextHolidayCard } from '@/components/holidays/next-holiday-card';
import { JsonLd } from '@/components/json-ld';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { displayCurrency } from '@/lib/currency';
import { VisaCategoryList } from '@/components/visa-category-list';
import { WEEKEND_ANCHOR, WeekendTrips, WeekendTripsSkeleton } from '@/components/weekend-trips';
import { WeekendTripsTeaser } from '@/components/weekend-trips-teaser';
import { weekendOrigin } from '@/lib/search/weekend';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';
import { viewerPassportCheck } from '@/lib/passport';

export const dynamic = 'force-dynamic';

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);

  const user = await getCurrentUser();
  const passport = user?.passports[0]?.countryCode ?? 'AZ';
  const all = await getDestinations(passport, locale);
  // Passport validity banner + chips: signed-in users with an expiry date only.
  const pv = user ? await viewerPassportCheck(user) : null;
  const overview = pv?.expiresOn ? pv.overview() : null;
  const passportList = overview
    ? {
        blocked: new Set(overview.blocked.map((b) => b.rule.destinationCode)),
        expired: overview.status === 'expired',
      }
    : null;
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
        <NextHolidayCard t={t} locale={locale} user={user} />
        <div id={WEEKEND_ANCHOR} className="scroll-mt-20">
          {user ? (
            <Suspense fallback={<WeekendTripsSkeleton t={t} origin={weekendOrigin(user)} />}>
              <WeekendTrips t={t} locale={locale} user={user} userId={user.id} destinations={all} />
            </Suspense>
          ) : (
            <WeekendTripsTeaser t={t} locale={locale} />
          )}
        </div>
        <VisaCategoryList
          t={t}
          locale={locale}
          items={all}
          passportName={regionName(locale, passport)}
          passport={passportList}
        />
        <GuidesHub t={t} locale={locale} signedIn={!!user} />
        <Features t={t} locale={locale} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
