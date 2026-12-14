import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronRight, Ticket } from 'lucide-react';
import { bookingRepo, getPrisma } from '@travelapp/db';
import { formatDate, formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/bookings'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).book;
  return pageMetadata(locale, { title: t.mine.title, path: '/bookings', index: false });
}

export default async function BookingsPage({ params }: PageProps<'/[locale]/bookings'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, '/bookings');
  const t = getMessages(locale);
  const b = t.book;
  const list = await bookingRepo.listBookings(getPrisma(), user.id);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{b.mine.title}</h1>
          <Link
            href={`/${locale}/book`}
            className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {b.cta}
          </Link>
        </div>
        {list.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-ink-200 p-10 text-center">
            <Ticket className="mx-auto size-8 text-ink-300" aria-hidden />
            <p className="mt-3 text-ink-500">{b.mine.empty}</p>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {list.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/${locale}/bookings/${x.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-ink-100 hover:bg-ink-50/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-semibold">
                      {x.origin}
                      <ArrowRight className="size-3.5 text-ink-400" aria-hidden />
                      {x.destination}
                      {x.testMode && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                          {b.mine.test}
                        </span>
                      )}
                    </span>
                    <span className="block text-sm text-ink-500">
                      {`${formatDate(locale, x.departAt, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })} · ${x.airline}`}
                    </span>
                  </span>
                  <span className="font-semibold">
                    {formatMoney(locale, x.totalCents, x.currency)}
                  </span>
                  <ChevronRight className="size-4 text-ink-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
