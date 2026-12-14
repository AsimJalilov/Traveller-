import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createBookingProvider } from '@travelapp/core/booking';
import { formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { CheckoutForm } from '@/components/booking/checkout-form';
import { Itinerary, OfferFacts, TestModeBanner } from '@/components/booking/itinerary';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/book/[offerId]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).book;
  return pageMetadata(locale, { title: t.checkout.title, path: '/book', index: false });
}

export default async function OfferPage({ params }: PageProps<'/[locale]/book/[offerId]'>) {
  const { locale: l, offerId: raw } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const offerId = decodeURIComponent(raw);
  const user = await requireUser(locale, `/book/${raw}`);
  const t = getMessages(locale);
  const b = t.book;
  const provider = createBookingProvider();
  const offer = provider ? await provider.getOffer(offerId) : null;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/book`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.title}
        </Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{b.checkout.title}</h1>
        {!offer ? (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
          >
            {b.errors.expired}
          </p>
        ) : (
          <div className="mt-6 space-y-6">
            {provider?.testMode && <TestModeBanner t={b} />}
            <section
              aria-labelledby="summary"
              className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100"
            >
              <div className="flex items-start justify-between gap-4">
                <h2 id="summary" className="font-semibold">
                  {b.checkout.summary}
                </h2>
                <span className="text-xl font-bold">
                  {formatMoney(locale, offer.totalCents, offer.currency)}
                </span>
              </div>
              <div className="mt-3 space-y-3">
                <OfferFacts t={b} offer={offer} />
                <Itinerary locale={locale} t={b} slices={offer.slices} />
              </div>
            </section>
            <CheckoutForm
              locale={locale}
              t={b}
              offerId={offer.id}
              passengers={offer.passengerIds.length}
              totalCents={offer.totalCents}
              currency={offer.currency}
              email={user.email ?? ''}
              today={new Date().toISOString().slice(0, 10)}
            />
          </div>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
