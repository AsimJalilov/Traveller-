import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import {
  ADMIN_TRANSITIONS,
  isContactUsable,
  maskIban,
  type ClaimStatus,
} from '@travelapp/core/compensation';
import { airlineRepo, claimRepo, getPrisma } from '@travelapp/db';
import { format, formatDate, formatMoney, getMessages, type Locale } from '@travelapp/i18n';
import { ClaimStatusForm } from '@/components/admin/claim-status-form';
import { PageTitle, Toast } from '@/components/admin/ui';
import { ClaimStatusBadge } from '@/components/claims/status-badge';

export const dynamic = 'force-dynamic';

export default async function AdminClaimPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/claims/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const sp = await searchParams;
  const db = getPrisma();
  const claim = await claimRepo.adminGetClaim(db, id);
  if (!claim) notFound();
  const contact = await airlineRepo.getAirlineContact(db, claim.carrier);
  const m = getMessages(locale);
  const t = m.admin.claims;
  const money = (minor: number) => formatMoney(locale, minor, claim.currency);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const options = ADMIN_TRANSITIONS[claim.status as ClaimStatus];
  // The full IBAN is needed only to make the payout.
  const iban = claim.payoutIban
    ? claim.status === 'paid'
      ? claim.payoutIban
      : maskIban(claim.payoutIban)
    : '—';

  const rows: [string, React.ReactNode][] = [
    [t.detail.passenger, claim.passengerName],
    [t.detail.email, claim.user.email ?? '—'],
    [
      t.detail.bookingRef,
      <span key="b" className="font-mono">
        {claim.bookingRef}
      </span>,
    ],
    [
      t.detail.iban,
      <span key="i" className="font-mono">
        {iban}
      </span>,
    ],
    [
      t.detail.regime,
      `${claim.regime} · ${claim.distanceKm} km · ${claim.disruption}/${claim.reason}`,
    ],
    [m.claim.amount, money(claim.amountClaimed * 100)],
    [t.detail.submittedTo, claim.submittedTo ?? '—'],
    [t.detail.submittedAt, claim.submittedAt ? when.format(claim.submittedAt) : '—'],
    [
      t.detail.messageId,
      claim.submissionId ? (
        <span key="m" className="font-mono text-xs">
          {claim.submissionId}
        </span>
      ) : (
        '—'
      ),
    ],
    [t.detail.airlineRef, claim.airlineRef ?? '—'],
  ];

  return (
    <>
      <Link
        href={`/${locale}/admin/claims`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t.detail.back}
      </Link>
      <PageTitle
        title={`${claim.flightNumber} · ${claim.fromIata} → ${claim.toIata}`}
        action={<ClaimStatusBadge status={claim.status} t={m.claim.status} />}
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={m.admin.toast} />
      <p className="-mt-4 mb-6 text-sm text-ink-500">
        {formatDate(locale, claim.flightDate, { timeZone: 'UTC', dateStyle: 'long' })}
      </p>

      {!isContactUsable(contact) && ['signed', 'needs_contact'].includes(claim.status) && (
        <p className="mb-6 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <AlertTriangle className="size-4" aria-hidden />
          {t.detail.noContact}
          <Link
            href={
              contact
                ? `/${locale}/admin/airlines/${claim.carrier}`
                : `/${locale}/admin/airlines/new?carrier=${claim.carrier}`
            }
            className="font-semibold underline"
          >
            {t.detail.addContact}
          </Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-ink-500">{k}</dt>
                  <dd className="mt-0.5 font-medium break-words">{v}</dd>
                </div>
              ))}
            </dl>
            {claim.receivedMinor !== null && (
              <dl className="mt-5 grid gap-3 border-t border-ink-100 pt-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-ink-500">{t.detail.received}</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {money(claim.receivedMinor)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">
                    {format(t.detail.fee, { fee: claim.feePercent })}
                  </dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">
                    {money(claim.feeMinor ?? 0)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-500">{t.detail.payout}</dt>
                  <dd className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                    {money(claim.payoutMinor ?? 0)}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <h2 className="font-semibold">{t.detail.letter}</h2>
            <pre className="mt-3 max-h-96 overflow-auto rounded-xl bg-ink-50 p-4 text-xs leading-relaxed whitespace-pre-wrap">
              {claim.letter}
            </pre>
          </section>
        </div>

        <div className="space-y-6">
          {options.length > 0 ? (
            <ClaimStatusForm
              locale={locale}
              id={claim.id}
              from={claim.status}
              options={options}
              currency={claim.currency}
              feePercent={claim.feePercent}
              airlineRef={claim.airlineRef ?? ''}
              t={t.update}
              statusLabels={m.claim.status}
            />
          ) : (
            <p className="rounded-2xl bg-surface p-5 text-sm text-ink-500 ring-1 ring-ink-100">
              {t.update.none}
            </p>
          )}
          <section className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
            <h2 className="font-semibold">{t.detail.timeline}</h2>
            <ol className="mt-3 space-y-3">
              {claim.events.map((e) => (
                <li key={e.id} className="text-sm">
                  <span className="font-medium">
                    {(m.claim.status as Record<string, string>)[e.status] ?? e.status}
                  </span>
                  <span className="block text-xs text-ink-500">{when.format(e.createdAt)}</span>
                  {e.note && <span className="mt-1 block text-ink-700">{e.note}</span>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}
