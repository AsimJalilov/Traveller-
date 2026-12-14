import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, FileText } from 'lucide-react';
import { claimRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { ClaimStatusBadge } from '@/components/claims/status-badge';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/compensation/claims'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { title: getMessages(locale).claim.list.title, robots: { index: false } };
}

export default async function ClaimsPage({ params }: PageProps<'/[locale]/compensation/claims'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale, '/compensation/claims');
  const t = getMessages(locale);
  const c = t.claim;
  const claims = await claimRepo.listClaims(getPrisma(), user.id);
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">{c.list.title}</h1>
          <Link
            href={`/${locale}/compensation`}
            className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {c.list.check}
          </Link>
        </div>
        {claims.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-dashed border-ink-200 p-8 text-center text-ink-500">
            {c.list.empty}
          </p>
        ) : (
          <ul className="mt-6 space-y-3">
            {claims.map((cl) => (
              <li key={cl.id}>
                <Link
                  href={`/${locale}/compensation/claims/${cl.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-ink-100 transition hover:ring-brand-200"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <FileText className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {`${cl.flightNumber} · ${cl.fromIata} → ${cl.toIata}`}
                    </span>
                    <span className="block text-sm text-ink-500">
                      {dateFmt.format(cl.flightDate)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-bold">
                      {new Intl.NumberFormat(locale, {
                        style: 'currency',
                        currency: cl.currency,
                        maximumFractionDigits: 0,
                      }).format(cl.amountClaimed)}
                    </span>
                    <ClaimStatusBadge status={cl.status} t={c.status} />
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
