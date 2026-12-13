import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  FileSignature,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { authorizationText, maskIban, SUCCESS_FEE_RATE } from '@travelapp/core/compensation';
import { claimRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale } from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { SignForm } from '@/components/claims/sign-form';
import { ClaimStatusBadge } from '@/components/claims/status-badge';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { withdrawClaimAction } from '../../claim/actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/compensation/claims/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { title: getMessages(locale).claim.metaTitle, robots: { index: false } };
}

export default async function ClaimPage({
  params,
  searchParams,
}: PageProps<'/[locale]/compensation/claims/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale, `/compensation/claims/${id}`);
  const claim = await claimRepo.getClaim(getPrisma(), user.id, id);
  if (!claim) notFound();
  const sp = await searchParams;
  const t = getMessages(locale);
  const c = t.claim;
  const d = c.detail;
  const fee = SUCCESS_FEE_RATE * 100;
  const flightDate = claim.flightDate.toISOString().slice(0, 10);
  const money = (n: number) =>
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: claim.currency,
      maximumFractionDigits: 2,
    }).format(n);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const english = authorizationText(
    { passengerName: claim.passengerName, flightNumber: claim.flightNumber, flightDate },
    fee,
  );
  const canWithdraw = ['draft', 'signed', 'needs_contact'].includes(claim.status);
  const toasts = { ...c.toast, duplicate: c.errors.duplicate };

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/compensation/claims`}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {c.list.title}
        </Link>
        <div className="mt-3">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={toasts} />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {format(c.summary, {
                flight: claim.flightNumber,
                date: flightDate,
                from: claim.fromIata,
                to: claim.toIata,
              })}
            </h1>
            <div className="mt-2">
              <ClaimStatusBadge status={claim.status} t={c.status} />
            </div>
          </div>
          <p className="text-right">
            <span className="block text-xs text-ink-500">{c.amount}</span>
            <span className="text-2xl font-extrabold">
              {new Intl.NumberFormat(locale, {
                style: 'currency',
                currency: claim.currency,
                maximumFractionDigits: 0,
              }).format(claim.amountClaimed)}
            </span>
          </p>
        </div>

        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            [d.passenger, claim.passengerName],
            [d.bookingRef, claim.bookingRef],
            [d.iban, claim.payoutIban ? maskIban(claim.payoutIban) : '—'],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white p-3 ring-1 ring-ink-100">
              <dt className="text-xs text-ink-500">{k}</dt>
              <dd className="font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>

        {claim.payoutMinor !== null && claim.feeMinor !== null && (
          <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
            <p className="font-semibold">
              {format(claim.status === 'payout_sent' ? d.paidOut : d.payout, {
                amount: money(claim.payoutMinor / 100),
              })}
            </p>
            <p>{format(d.fee, { fee, amount: money(claim.feeMinor / 100) })}</p>
          </div>
        )}

        <section
          aria-labelledby="letter-title"
          className="mt-8 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
        >
          <h2 id="letter-title" className="text-lg font-bold">
            {d.letterTitle}
          </h2>
          <p className="mt-1 text-sm text-ink-500">{d.letterNote}</p>
          {claim.letterProvider === 'claude' && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">
              <Sparkles className="size-3.5" aria-hidden /> {d.letterAi}
            </p>
          )}
          <pre
            lang="en"
            className="mt-4 max-h-96 overflow-auto rounded-2xl bg-ink-50 p-4 font-sans text-sm whitespace-pre-wrap text-ink-800"
          >
            {claim.letter}
          </pre>
        </section>

        <section
          aria-labelledby="auth-title"
          className="mt-6 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
        >
          <h2 id="auth-title" className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck className="size-5 text-brand-600" aria-hidden /> {d.authTitle}
          </h2>
          <p className="mt-2 text-sm text-ink-700">{format(d.authSummary, { fee })}</p>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold text-brand-700">
              {d.authEnglish}
            </summary>
            <p lang="en" className="mt-2 rounded-xl bg-ink-50 p-3 whitespace-pre-line text-ink-700">
              {english}
            </p>
          </details>

          {claim.status === 'draft' ? (
            <div className="mt-6 border-t border-ink-100 pt-6">
              <h3 className="flex items-center gap-2 font-semibold">
                <FileSignature className="size-4 text-emerald-700" aria-hidden /> {d.signTitle}
              </h3>
              <SignForm t={c} locale={locale} id={claim.id} />
            </div>
          ) : claim.signedAt ? (
            <div className="mt-6 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-semibold">
                {format(d.signed, { date: when.format(claim.signedAt) })}
              </p>
              <p className="mt-1 font-serif text-lg italic">{claim.signatureName}</p>
              <p className="mt-2 text-xs break-all text-emerald-800">
                {d.fingerprint}: {claim.signatureHash}
              </p>
              {claim.status === 'signed' && <p className="mt-2">{d.nextSigned}</p>}
            </div>
          ) : null}
        </section>

        <section aria-labelledby="timeline-title" className="mt-6">
          <h2 id="timeline-title" className="text-lg font-bold">
            {d.timeline}
          </h2>
          <ol className="mt-3 space-y-2">
            {claim.events.map((e, i) => (
              <li key={e.id} className="flex items-start gap-3 text-sm">
                {i === claim.events.length - 1 ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 size-4 shrink-0 text-ink-300" aria-hidden />
                )}
                <span>
                  <span className="font-medium">
                    {(c.status as Record<string, string>)[e.status] ?? e.status}
                  </span>{' '}
                  <span className="text-ink-500">{when.format(e.createdAt)}</span>
                  {e.note && <span className="mt-0.5 block text-ink-700">{e.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {canWithdraw && (
          <form action={withdrawClaimAction} className="mt-8">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={claim.id} />
            <ConfirmButton
              message={d.withdrawConfirm}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
            >
              {d.withdraw}
            </ConfirmButton>
          </form>
        )}
      </main>
      <SiteFooter t={t} />
    </>
  );
}
