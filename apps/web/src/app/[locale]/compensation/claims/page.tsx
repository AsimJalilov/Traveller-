import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, FileText } from 'lucide-react';
import { claimRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { ClaimStatusBadge } from '@/components/claims/status-badge';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { ButtonLink } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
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
        <PageHeader
          title={c.list.title}
          action={<ButtonLink href={`/${locale}/compensation`}>{c.list.check}</ButtonLink>}
        />
        {claims.length === 0 ? (
          <p className="mt-8 rounded-group bg-surface p-8 text-center ring-1 ring-separator text-ink-500">
            {c.list.empty}
          </p>
        ) : (
          <ul className="mt-6 divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
            {claims.map((cl) => (
              <li key={cl.id}>
                <Link
                  href={`/${locale}/compensation/claims/${cl.id}`}
                  className="flex min-h-11 items-center gap-4 px-4 py-3 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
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
