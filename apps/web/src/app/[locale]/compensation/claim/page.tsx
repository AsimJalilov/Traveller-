import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Plane } from 'lucide-react';
import { format, getMessages, isLocale } from '@travelapp/i18n';
import { SUCCESS_FEE_PERCENT } from '@travelapp/core/compensation';
import { ClaimForm } from '@/components/claims/claim-form';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { readCheckValues, runCheck } from '@/lib/compensation';
import { todayUtc } from '@/lib/search/search';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/compensation/claim'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { title: getMessages(locale).claim.metaTitle, robots: { index: false } };
}

export default async function StartClaimPage({
  params,
  searchParams,
}: PageProps<'/[locale]/compensation/claim'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const query = new URLSearchParams(
    Object.entries(sp).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])),
  ).toString();
  const user = await requireUser(locale, `/compensation/claim?${query}`);
  const t = getMessages(locale);
  const c = t.claim;
  const values = readCheckValues(sp);
  const check = await runCheck(values, todayUtc());
  const a = check.ok ? check.result.assessment : null;
  const eligible = a && (a.outcome === 'eligible' || a.outcome === 'reduced');
  const amount = a
    ? new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: a.currency,
        maximumFractionDigits: 0,
      }).format(a.amount)
    : '';

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/compensation?${query}`}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-ink-500 hover:bg-surface hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t.compensation.title}
        </Link>
        <h1 className="mt-3 text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {c.title}
        </h1>
        <p className="mt-1.5 text-ink-500">{c.subtitle}</p>

        {!eligible ? (
          <p role="alert" className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {c.errors.notEligible}
          </p>
        ) : (
          <section className="mt-6 rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-medium text-ink-700">
                <Plane className="size-4 text-emerald-700" aria-hidden />
                {format(c.summary, {
                  flight: values.flight,
                  date: values.date,
                  from: values.from,
                  to: values.to,
                })}
              </p>
              <p className="text-right">
                <span className="block text-xs text-ink-500">{c.amount}</span>
                <span className="text-lg font-extrabold text-emerald-800">{amount}</span>
              </p>
            </div>
            <ClaimForm
              t={c}
              locale={locale}
              feePercent={SUCCESS_FEE_PERCENT}
              check={Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ''))}
            />
          </section>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
