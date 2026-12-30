import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronRight, Ticket } from 'lucide-react';
import { bookingRepo, getPrisma } from '@travelapp/db';
import { formatDate, formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { ButtonLink } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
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
        <PageHeader
          title={b.mine.title}
          action={<ButtonLink href={`/${locale}/book`}>{b.cta}</ButtonLink>}
        />
        {list.length === 0 ? (
          <div className="mt-8 rounded-group bg-surface p-8 text-center ring-1 ring-separator">
            <Ticket className="mx-auto size-8 text-ink-400" aria-hidden />
            <p className="mt-3 text-ink-500">{b.mine.empty}</p>
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
            {list.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/${locale}/bookings/${x.id}`}
                  className="flex min-h-11 items-center gap-4 px-4 py-3 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-semibold">
                      {x.origin}
                      <ArrowRight className="size-3.5 text-ink-500" aria-hidden />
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
                  <ChevronRight className="size-4 text-ink-500" aria-hidden />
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
