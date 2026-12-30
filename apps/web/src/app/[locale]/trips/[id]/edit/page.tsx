import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { MAX_TRAVELERS, TRAVEL_STYLES, isoDay, type TravelStyle } from '@travelapp/core';
import { getPrisma, tripRepo } from '@travelapp/db';
import { getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DeleteTripButton } from '@/components/trips/trip-actions';
import { TripForm } from '@/components/trips/trip-form';
import { getViewerPassport, requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { tripAirportOptions, tripFormDestinations } from '@/lib/trip-form';
import { deleteTripAction, updateTripAction } from '../../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips/[id]/edit'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).trips.form.editTitle,
    path: '/trips',
    index: false,
  });
}

export default async function EditTripPage({ params }: PageProps<'/[locale]/trips/[id]/edit'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, `/trips/${id}/edit`);
  const trip = await tripRepo.getTrip(getPrisma(), user.id, id);
  if (!trip) notFound();
  const t = getMessages(locale);
  const destinations = await tripFormDestinations(await getViewerPassport(), locale);
  const airports = await tripAirportOptions(locale, destinations);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/trips/${id}`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t.trips.form.cancel}
        </Link>
        <h1 className="mt-4 mb-6 text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {t.trips.form.editTitle}
        </h1>
        <TripForm
          locale={locale}
          t={t.trips}
          visaType={t.visaType}
          calc={t.calculator}
          action={updateTripAction}
          destinations={destinations}
          values={{
            id: trip.id,
            destinationCode: trip.destinationCode,
            startDate: isoDay(trip.startDate),
            endDate: isoDay(trip.endDate),
            originAirport: trip.originAirport,
            travelers: trip.travelers,
            style: (TRAVEL_STYLES as readonly string[]).includes(trip.style)
              ? (trip.style as TravelStyle)
              : 'budget',
            arrivalAirport: trip.arrivalAirport,
            transitAirports: trip.transitAirports,
          }}
          airports={airports}
          airportT={t.airportGuide}
          today={null}
          maxTravelers={MAX_TRAVELERS}
          styles={TRAVEL_STYLES}
          cancelHref={`/${locale}/trips/${id}`}
          submitLabel={t.trips.form.save}
        />
        <section
          aria-labelledby="delete-trip-title"
          className="mt-6 rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8"
        >
          <h2 id="delete-trip-title" className="text-lg font-bold">
            {t.trips.deleteTitle}
          </h2>
          <p className="mt-1 mb-4 text-sm text-ink-500">{t.trips.confirmDelete}</p>
          <DeleteTripButton
            action={deleteTripAction}
            locale={locale}
            tripId={trip.id}
            labels={{
              delete: t.trips.delete,
              confirmTitle: t.trips.confirmDeleteTitle,
              confirmText: t.trips.confirmDelete,
              cancel: t.trips.form.cancel,
            }}
          />
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
