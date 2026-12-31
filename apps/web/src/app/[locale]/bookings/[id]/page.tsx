import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { bookingRepo, flightRepo, getPrisma } from '@travelapp/db';
import { DELAY_THRESHOLDS, MAX_ACTIVE_FLIGHTS } from '@travelapp/core';
import { BookingChangeCard, FlightCard } from '@/components/flights/flight-card';
import { Button } from '@/components/ui/button';
import { bookingChangeView, flightAlertsOn, flightCardView } from '@/lib/flight-alerts';
import { trackBookingAction } from '@/app/[locale]/trips/flight-actions';
import {
  format,
  formatDate,
  formatMoney,
  getMessages,
  isLocale,
  type Locale,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { Itinerary, TestModeBanner } from '@/components/booking/itinerary';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/bookings/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).book;
  return pageMetadata(locale, { title: t.mine.title, path: '/bookings', index: false });
}

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<'/[locale]/bookings/[id]'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, `/bookings/${id}`);
  const booking = await bookingRepo.getBooking(getPrisma(), user.id, id);
  if (!booking) notFound();
  const t = getMessages(locale);
  const b = t.book;
  const fa = t.flightAlerts;
  const db = getPrisma();
  const alertsOn = flightAlertsOn();
  const changes = (await flightRepo.changesForBooking(db, user.id, booking.id)).map((c) =>
    bookingChangeView(c, locale, booking.bookingRef),
  );
  const flights = alertsOn
    ? (await flightRepo.listBookingFlights(db, user.id, booking.id)).map((f) =>
        flightCardView(f, locale),
      )
    : [];
  const toast = typeof sp.toast === 'string' ? sp.toast : undefined;
  const toastError =
    toast === 'flightLimit'
      ? format(fa.errors.flight_limit, { limit: MAX_ACTIVE_FLIGHTS })
      : toast === 'rateLimited'
        ? fa.errors.rate_limited
        : toast === 'error'
          ? fa.errors.generic
          : null;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/bookings`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.mine.back}
        </Link>
        <div className="mt-4">
          <Toast kind={toast} t={{ ...b.toast, flightsTracked: fa.booking.trackedToast }} />
          {toastError ? (
            <p
              role="alert"
              className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
            >
              {toastError}
            </p>
          ) : null}
        </div>
        <h1 className="text-title-1 text-label">{`${booking.origin} → ${booking.destination}`}</h1>
        <p className="mt-1 text-sm text-ink-500">
          {format(b.mine.booked, {
            date: formatDate(locale, booking.createdAt, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
          })}
        </p>
        {booking.testMode && (
          <div className="mt-4">
            <TestModeBanner t={b} />
          </div>
        )}
        {changes.length > 0 && (
          <section id="changes" aria-labelledby="changes-title" className="mt-6 scroll-mt-20">
            <h2 id="changes-title" className="mb-2 px-1 text-title-2 text-label">
              {fa.booking.changesTitle}
            </h2>
            <div className="flex flex-col gap-3">
              {changes.map((c) => (
                <BookingChangeCard key={c.id} c={c} t={fa} />
              ))}
            </div>
          </section>
        )}
        <section className="mt-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-ink-500">{b.mine.reference}</dt>
              <dd className="mt-0.5 font-mono text-lg font-bold tracking-widest">
                {booking.bookingRef}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">{b.mine.paid}</dt>
              <dd className="mt-0.5 text-lg font-bold">
                {formatMoney(locale, booking.totalCents, booking.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">{b.checkout.summary}</dt>
              <dd className="mt-0.5 font-semibold">{booking.airline}</dd>
            </div>
          </dl>
          <div className="mt-5 border-t border-ink-100 pt-4">
            <Itinerary locale={locale} t={b} slices={booking.itinerary} />
          </div>
        </section>
        {alertsOn && (
          <section
            id="flight-status"
            aria-labelledby="flight-status-title"
            className="mt-4 scroll-mt-20 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
          >
            <h2 id="flight-status-title" className="font-semibold">
              {fa.rowTitle}
            </h2>
            {flights.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-3">
                {flights.map((f) => (
                  <FlightCard
                    key={f.id}
                    f={f}
                    t={fa}
                    locale={locale}
                    back={`/${locale}/bookings/${booking.id}`}
                    thresholds={DELAY_THRESHOLDS}
                  />
                ))}
              </ul>
            ) : (
              <form action={trackBookingAction} className="mt-2">
                <p className="text-subhead text-secondary-label">{fa.booking.trackHint}</p>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="bookingId" value={booking.id} />
                <Button type="submit" variant="tinted" className="mt-3" data-testid="booking-track">
                  {fa.booking.track}
                </Button>
              </form>
            )}
            <p className="mt-3 text-footnote text-secondary-label">{fa.disclaimer}</p>
          </section>
        )}
        <section className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <h2 className="font-semibold">{b.mine.passengers}</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {booking.passengers.map((p, i) => (
                <li
                  key={i}
                >{`${b.checkout.titles[p.title]} ${p.givenName.toUpperCase()} ${p.familyName.toUpperCase()}`}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <h2 className="font-semibold">{b.mine.contact}</h2>
            <p className="mt-2 text-sm">{booking.contactEmail}</p>
            <p className="text-sm">{booking.contactPhone}</p>
          </div>
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
