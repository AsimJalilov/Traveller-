import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { MAX_TRAVELERS, TRAVEL_STYLES } from '@travelapp/core';
import { getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TripForm } from '@/components/trips/trip-form';
import { TripLimitCard } from '@/components/trips/trip-ui';
import { getViewerPassport, requireUser } from '@/lib/auth/session';
import { todayUtc } from '@/lib/search/search';
import { pageMetadata } from '@/lib/seo';
import { newTripValues, tripFormDestinations } from '@/lib/trip-form';
import { tripUsage } from '@/lib/trips';
import { createTripAction } from '../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips/new'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).trips.form.newTitle,
    path: '/trips/new',
    index: false,
  });
}

export default async function NewTripPage({
  params,
  searchParams,
}: PageProps<'/[locale]/trips/new'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, '/trips/new');
  const t = getMessages(locale);
  const today = todayUtc();
  const usage = await tripUsage(user.id, today);
  // At the limit the form is not shown: it could only be refused.
  const full = usage.used >= usage.limit;
  const destinations = full ? [] : await tripFormDestinations(await getViewerPassport(), locale);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/trips`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t.trips.backToList}
        </Link>
        <h1 className="mt-4 mb-6 text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {t.trips.form.newTitle}
        </h1>
        {full ? (
          <TripLimitCard t={t.trips} locale={locale} n={usage.limit} premium={usage.premium} />
        ) : (
          <TripForm
            locale={locale}
            t={t.trips}
            visaType={t.visaType}
            calc={t.calculator}
            action={createTripAction}
            destinations={destinations}
            values={newTripValues(await searchParams, today, user.homeAirport)}
            today={today}
            maxTravelers={MAX_TRAVELERS}
            styles={TRAVEL_STYLES}
            cancelHref={`/${locale}/trips`}
            submitLabel={t.trips.form.create}
          />
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
