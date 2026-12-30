import Link from 'next/link';
import { EyeOff, ShieldOff } from 'lucide-react';
import { getPrisma, moderationRepo } from '@travelapp/db';
import { formatDate, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

const TABS = ['open', 'actioned', 'dismissed'] as const;

export default async function AdminReportsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/reports'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.reports;
  const status = TABS.find((s) => s === sp.status) ?? 'open';
  const page = Math.max(1, Number(sp.page) || 1);
  const db = getPrisma();
  const [list, counts] = await Promise.all([
    moderationRepo.adminListReports(db, status, page),
    moderationRepo.adminReportCounts(db),
  ]);
  const href = (s: string, p = 1) =>
    `/${locale}/admin/reports?status=${s}${p > 1 ? `&page=${p}` : ''}`;
  const tab = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${active ? 'bg-ink-900 text-on-fill ring-ink-900' : 'bg-surface text-ink-700 ring-ink-200 hover:ring-ink-400'}`;

  return (
    <>
      <PageTitle title={t.title} />
      <nav aria-label={t.title} className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((s) => (
          <Link
            key={s}
            href={href(s)}
            className={tab(status === s)}
            aria-current={status === s ? 'page' : undefined}
          >
            {`${t.tabs[s]} · ${counts[s]}`}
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
                <th className="px-4 py-3 font-semibold">{t.cols.reason}</th>
                <th className="px-4 py-3 font-semibold">{t.cols.target}</th>
                <th className="hidden px-4 py-3 font-semibold sm:table-cell">{t.cols.reporter}</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">{t.cols.plan}</th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">{t.cols.date}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {list.items.map((r) => (
                <tr key={r.id} className="hover:bg-ink-50/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/reports/${r.id}`}
                      className="font-semibold text-brand-700 hover:underline"
                    >
                      {m.buddy.report.reasons[r.reason]}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5">
                      {r.target.displayName}
                      {r.target.buddySuspension && (
                        <ShieldOff
                          className="size-4 text-rose-600"
                          aria-label={t.detail.suspended}
                        />
                      )}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">{r.reporter.displayName}</td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {r.plan ? (
                      <span className="inline-flex items-center gap-1.5">
                        {regionName(locale, r.plan.destinationCode)}
                        {r.plan.hiddenAt && (
                          <EyeOff className="size-4 text-amber-600" aria-label={t.detail.hidden} />
                        )}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="hidden px-4 py-3 text-ink-500 lg:table-cell">
                    {formatDate(locale, r.createdAt)}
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
            {page > 1 && (
              <Link
                className="inline-flex min-h-11 items-center font-semibold text-brand-700"
                href={href(status, page - 1)}
              >
                {m.admin.table.prev}
              </Link>
            )}
            {page < list.pages && (
              <Link
                className="inline-flex min-h-11 items-center font-semibold text-brand-700"
                href={href(status, page + 1)}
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
