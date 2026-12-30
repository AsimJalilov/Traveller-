import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Pencil, Plus } from 'lucide-react';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale, plural } from '@travelapp/i18n';
import { CategoryLine, KindBadge } from '@/components/discount-codes/code-card';
import { StatusPill, WithdrawButton } from '@/components/discount-codes/status';
import { statusReasonText } from '@/components/discount-codes/ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { formatDate } from '@travelapp/i18n';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/discount-codes/mine'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getMessages(locale).discountCodes.mine, robots: { index: false, follow: false } };
}

export default async function MyDiscountCodesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/discount-codes/mine'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) notFound();
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user)
    redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/discount-codes/mine`)}`);
  const t = getMessages(locale);
  const tc = t.discountCodes;
  const data = await discountCodeRepo.myCodes(getPrisma(), user.id);
  const highlight = typeof sp.highlight === 'string' ? sp.highlight : null;
  const toast =
    sp.toast === 'pending'
      ? tc.toast.pending
      : sp.toast === 'withdrawn'
        ? tc.toast.withdrawn
        : null;
  const here = `/${locale}/discount-codes/mine`;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={`/${locale}/discount-codes`}
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {tc.title}
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
              {tc.mine}
            </h1>
            <p className="mt-2 text-sm text-ink-700">
              {format(tc.mineView.activeUsage, { n: data.activeCount })}
            </p>
            {data.postedCount < 3 && (
              <p className="mt-1 text-sm text-ink-500">{tc.mineView.premodNote}</p>
            )}
          </div>
          <Link
            href={`/${locale}/discount-codes/new`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
          >
            <Plus aria-hidden className="size-4" />
            {tc.share}
          </Link>
        </div>
        {toast && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
          >
            <CheckCircle2 aria-hidden className="size-4 shrink-0" />
            {toast}
          </p>
        )}
        {data.items.length === 0 ? (
          <div className="rounded-group bg-surface p-8 text-center ring-1 ring-separator">
            <p className="text-lg font-semibold">{tc.empty.mine}</p>
            <p className="mt-1 text-ink-700">{tc.empty.hint}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {data.items.map((c) => {
              const reason = statusReasonText(tc, c.status, c.statusReason);
              return (
                <li
                  key={c.id}
                  id={`code-${c.id}`}
                  className={`rounded-group bg-surface p-5 ring-1 ${highlight === c.id ? 'ring-2 ring-brand-600' : 'ring-separator'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <CategoryLine t={tc} category={c.category} />
                    <KindBadge t={tc} kind={c.kind} />
                  </div>
                  <h2 className="text-lg font-bold break-words">
                    <Link
                      href={`/${locale}/discount-codes/${c.id}`}
                      className="inline-flex min-h-11 items-center hover:underline"
                    >
                      {c.brand}
                    </Link>
                  </h2>
                  <p className="mt-1 font-mono tracking-widest break-all text-ink-700">{c.code}</p>
                  <p className="mt-1 text-sm text-ink-700">
                    {formatDate(locale, new Date(`${c.validUntil}T00:00:00Z`))} ·{' '}
                    <span className="font-semibold text-brand-700">
                      {format(tc.percentValue, { n: c.percent })}
                    </span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusPill t={tc} status={c.status} />
                    <span className="text-sm text-ink-500">
                      {plural(locale, tc.mineView.reveals, c.reveals)} ·{' '}
                      {format(tc.feedback.summary, {
                        worked: c.summary.worked,
                        failed: c.summary.failed,
                      })}
                    </span>
                  </div>
                  {reason && <p className="mt-2 text-sm text-ink-700">{reason}</p>}
                  {c.editable && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link
                        href={`/${locale}/discount-codes/${c.id}/edit`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-surface px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                      >
                        <Pencil aria-hidden className="size-4" />
                        {tc.edit}
                      </Link>
                      <WithdrawButton t={tc} id={c.id} after={`${here}?toast=withdrawn`} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
