import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Pencil } from 'lucide-react';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale, plural } from '@travelapp/i18n';
import { DiscountCodeCard } from '@/components/discount-codes/code-card';
import { StatusPill, WithdrawButton } from '@/components/discount-codes/status';
import { Disclaimer, signInHref, statusReasonText } from '@/components/discount-codes/ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser, isStaff } from '@/lib/auth/session';
import { discountCodesEnabled, toCard } from '@/lib/discount-codes';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/discount-codes/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getMessages(locale).discountCodes.title,
    robots: { index: false, follow: false },
  };
}

/** Only internal list URLs are accepted as the back link (keeps the filters). */
function backHref(locale: string, raw: string | string[] | undefined) {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const base = `/${locale}/discount-codes`;
  return v && (v === base || v.startsWith(`${base}?`)) && !v.includes('//') ? v : base;
}

export default async function DiscountCodePage({
  params,
  searchParams,
}: PageProps<'/[locale]/discount-codes/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) notFound();
  const sp = await searchParams;
  const t = getMessages(locale);
  const tc = t.discountCodes;
  const user = await getCurrentUser().catch(() => null);
  const code = await discountCodeRepo.getCode(getPrisma(), id, {
    userId: user?.id ?? null,
    isAdmin: isStaff(user),
  });
  // Not listed: 404 for everyone except the poster, the claimant and admins.
  if (!code) notFound();
  const card = toCard(code, locale);
  const back = backHref(locale, sp.back);
  const here = `/${locale}/discount-codes/${id}`;
  const toast =
    sp.toast === 'posted' ? tc.toast.posted : sp.toast === 'saved' ? tc.toast.saved : null;
  const reason = code.owner ? statusReasonText(tc, code.status, code.owner.statusReason) : null;
  const editable = card.isOwner && (code.status === 'pending' || code.status === 'published');

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={back}
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {tc.title}
        </Link>
        {toast && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
          >
            <CheckCircle2 aria-hidden className="size-4" />
            {toast}
          </p>
        )}
        {card.isOwner && code.owner && (
          <section
            aria-label={tc.status.label}
            className="rounded-card bg-white p-5 shadow-soft ring-1 ring-ink-100"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-ink-500">{tc.status.label}:</span>
              <StatusPill t={tc} status={code.status} />
            </div>
            {reason && <p className="mt-2 text-sm text-ink-700">{reason}</p>}
            <p className="mt-2 text-sm text-ink-700">
              {plural(locale, tc.mineView.reveals, code.owner.reveals)} ·{' '}
              {format(tc.feedback.summary, {
                worked: code.owner.worked,
                failed: code.owner.failed,
              })}
            </p>
            {editable && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/${locale}/discount-codes/${id}/edit`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                >
                  <Pencil aria-hidden className="size-4" />
                  {tc.edit}
                </Link>
                <WithdrawButton
                  t={tc}
                  id={id}
                  after={`/${locale}/discount-codes/mine?toast=withdrawn`}
                />
              </div>
            )}
          </section>
        )}
        <DiscountCodeCard
          t={tc}
          locale={locale}
          card={card}
          signedIn={!!user}
          signInHref={signInHref(locale, here)}
          variant="detail"
        />
        <Disclaimer text={tc.disclaimer} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
