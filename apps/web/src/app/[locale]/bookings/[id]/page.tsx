import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { bookingRepo, getPrisma } from '@travelapp/db';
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

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/bookings`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.mine.back}
        </Link>
        <div className="mt-4">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={b.toast} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">{`${booking.origin} → ${booking.destination}`}</h1>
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
        <section className="mt-6 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100">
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
        <section className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100">
            <h2 className="font-semibold">{b.mine.passengers}</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {booking.passengers.map((p, i) => (
                <li
                  key={i}
                >{`${b.checkout.titles[p.title]} ${p.givenName.toUpperCase()} ${p.familyName.toUpperCase()}`}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100">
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
