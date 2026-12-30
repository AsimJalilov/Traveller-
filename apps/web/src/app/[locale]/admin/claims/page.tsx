import Link from 'next/link';
import { claimRepo, getPrisma, type ClaimStatus } from '@travelapp/db';
import { formatDate, formatMoney, getMessages, plural, type Locale } from '@travelapp/i18n';
import { ClaimStatusBadge } from '@/components/claims/status-badge';
import { PageTitle } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

const STATUSES: ClaimStatus[] = [
  'needs_contact',
  'submitted',
  'airline_replied',
  'escalated',
  'paid',
  'payout_sent',
  'rejected',
  'signed',
  'draft',
  'withdrawn',
];

export default async function AdminClaimsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/claims'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.claims;
  const status = STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);
  const db = getPrisma();
  const [list, counts] = await Promise.all([
    claimRepo.adminListClaims(db, { status, page }),
    claimRepo.adminClaimCounts(db),
  ]);
  const all = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const href = (s?: string, p?: number) => {
    const q = new URLSearchParams();
    if (s) q.set('status', s);
    if (p && p > 1) q.set('page', String(p));
    const qs = q.toString();
    return `/${locale}/admin/claims${qs ? `?${qs}` : ''}`;
  };
  const tab = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${active ? 'bg-ink-900 text-on-fill ring-ink-900' : 'bg-surface text-ink-700 ring-ink-200 hover:ring-ink-400'}`;

  return (
    <>
      <PageTitle title={t.title} />
      <nav aria-label={m.admin.claims.cols.status} className="mb-5 flex gap-2 overflow-x-auto pb-1">
        <Link href={href()} className={tab(!status)} aria-current={!status ? 'page' : undefined}>
          {`${t.all} · ${all}`}
        </Link>
        {STATUSES.filter((s) => counts[s]).map((s) => (
          <Link
            key={s}
            href={href(s)}
            className={tab(status === s)}
            aria-current={status === s ? 'page' : undefined}
          >
            {`${m.claim.status[s]} · ${counts[s]}`}
          </Link>
        ))}
      </nav>

      {list.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {t.empty}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-ink-100">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink-50 text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 font-semibold">{t.cols.flight}</th>
                <th className="hidden px-4 py-3 font-semibold sm:table-cell">{t.cols.route}</th>
                <th className="px-4 py-3 font-semibold">{t.cols.status}</th>
                <th className="hidden px-4 py-3 text-right font-semibold md:table-cell">
                  {t.cols.amount}
                </th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">{t.cols.updated}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.items.map((c) => (
                <tr key={c.id} className="hover:bg-ink-50/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/claims/${c.id}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {c.flightNumber}
                    </Link>
                    <span className="block text-xs text-ink-500">
                      {formatDate(locale, c.flightDate, { timeZone: 'UTC' })} · {c.regime}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">{`${c.fromIata} → ${c.toIata}`}</td>
                  <td className="px-4 py-3">
                    <ClaimStatusBadge status={c.status} t={m.claim.status} />
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">
                    {formatMoney(locale, c.receivedMinor ?? c.amountClaimed * 100, c.currency)}
                  </td>
                  <td className="hidden px-4 py-3 text-ink-500 lg:table-cell">
                    {formatDate(locale, c.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between text-sm text-ink-500">
        <span>{plural(locale, m.admin.table.total, list.total)}</span>
        {list.pages > 1 && (
          <span className="flex gap-2">
            {list.page > 1 && (
              <Link
                className="inline-flex min-h-11 items-center font-semibold text-brand-700"
                href={href(status, list.page - 1)}
              >
                {m.admin.table.prev}
              </Link>
            )}
            {list.page < list.pages && (
              <Link
                className="inline-flex min-h-11 items-center font-semibold text-brand-700"
                href={href(status, list.page + 1)}
              >
                {m.admin.table.next}
              </Link>
            )}
          </span>
        )}
      </div>
    </>
  );
}
