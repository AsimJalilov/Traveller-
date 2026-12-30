import Link from 'next/link';
import { AlertTriangle, CheckCircle2, CircleHelp, CloudOff } from 'lucide-react';
import type { VisaType } from '@travelapp/core';
import { getPrisma, visaRefreshRepo } from '@travelapp/db';
import { format, formatDate, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { PageTitle, Toast } from '@/components/admin/ui';
import { resolveVisaReview } from '../actions';

export const dynamic = 'force-dynamic';

const REFRESH_DAYS = (() => {
  const n = Number(process.env.VISA_REFRESH_DAYS);
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : 15;
})();

type Side = { type: VisaType; maxStayDays: number | null };

function readConflict(details: unknown): { stored: Side; source: Side } | null {
  const d = details as { stored?: Side; source?: Side } | null;
  return d?.stored && d?.source ? { stored: d.stored, source: d.source } : null;
}

export default async function VisaReviewPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-review'>) {
  const locale = (await params).locale as Locale;
  const toast = (await searchParams).toast;
  const m = getMessages(locale);
  const t = m.admin.visaReview;
  const db = getPrisma();
  const [runs, items] = await Promise.all([
    visaRefreshRepo.recentRuns(db, 5),
    visaRefreshRepo.openReviewItems(db),
  ]);
  const ruleIds = new Map(
    (
      await db.visaRule.findMany({
        where: {
          OR: items
            .filter((i) => i.destinationCode)
            .map((i) => ({
              passportCountryCode: i.passportCountryCode,
              destinationCode: i.destinationCode!,
            })),
        },
        select: { id: true, passportCountryCode: true, destinationCode: true },
      })
    ).map((r) => [`${r.passportCountryCode}-${r.destinationCode}`, r.id]),
  );
  const last = runs[0];
  const side = (s: Side) =>
    `${m.visaType[s.type]}, ${s.maxStayDays ? format(m.visaList.stay, { count: s.maxStayDays }) : t.noStay}`;
  const icon = { missing: CircleHelp, conflict: AlertTriangle, source_failed: CloudOff } as const;

  return (
    <>
      <PageTitle title={t.title} />
      <Toast kind={typeof toast === 'string' ? toast : undefined} t={{ resolved: t.resolved }} />
      <p className="max-w-3xl text-sm text-ink-500">{format(t.subtitle, { days: REFRESH_DAYS })}</p>

      <section className="mt-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <h2 className="font-semibold">{t.lastRun}</h2>
        {last ? (
          <div className="mt-2 space-y-1 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-medium">
                {formatDate(locale, last.startedAt, { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                  last.status === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-rose-50 text-rose-700 ring-rose-200'
                }`}
              >
                {last.status === 'ok' ? t.statusOk : t.statusFailed}
              </span>
              <span className="text-ink-500">{last.source}</span>
            </p>
            {last.status === 'ok' ? (
              <p className="text-ink-500">
                {format(t.runStats, {
                  updated: last.updated,
                  confirmed: last.confirmed,
                  added: last.added,
                  conflicts: last.conflicts,
                  missing: last.missing,
                })}
              </p>
            ) : (
              <p className="text-rose-700">{last.error}</p>
            )}
            <p className="text-ink-500">
              {format(t.nextRun, {
                date: formatDate(
                  locale,
                  new Date(last.startedAt.getTime() + REFRESH_DAYS * 86_400_000),
                ),
              })}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-500">{t.never}</p>
        )}
      </section>

      <h2 className="mt-8 text-lg font-semibold">{t.openTitle}</h2>
      {items.length === 0 ? (
        <p className="mt-3 flex items-center gap-3 rounded-2xl bg-emerald-50 p-5 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
          {t.empty}
        </p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {items.map((item) => {
            const Icon = icon[item.kind];
            const conflict = item.kind === 'conflict' ? readConflict(item.details) : null;
            const ruleId = item.destinationCode
              ? ruleIds.get(`${item.passportCountryCode}-${item.destinationCode}`)
              : undefined;
            const error =
              item.kind === 'source_failed'
                ? String((item.details as { error?: string } | null)?.error ?? '')
                : null;
            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-start"
              >
                <Icon
                  aria-hidden
                  className={`size-6 shrink-0 ${item.kind === 'conflict' ? 'text-amber-600' : 'text-ink-500'}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {item.destinationCode ? `${regionName(locale, item.destinationCode)} · ` : ''}
                    {t.kind[item.kind]}
                    <span className="ml-2 text-xs font-medium text-ink-500">
                      {regionName(locale, item.passportCountryCode)}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-ink-500">{t.hint[item.kind]}</p>
                  {conflict && (
                    <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="inline text-ink-500">{t.stored}: </dt>
                        <dd className="inline font-medium">{side(conflict.stored)}</dd>
                      </div>
                      <div>
                        <dt className="inline text-ink-500">{t.source}: </dt>
                        <dd className="inline font-medium">{side(conflict.source)}</dd>
                      </div>
                    </dl>
                  )}
                  {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {item.destinationCode &&
                    (ruleId ? (
                      <Link
                        href={`/${locale}/admin/visa-rules/${ruleId}`}
                        className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
                      >
                        {t.edit}
                      </Link>
                    ) : (
                      <Link
                        href={`/${locale}/admin/visa-rules/new?destination=${item.destinationCode}`}
                        className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
                      >
                        {t.enter}
                      </Link>
                    ))}
                  <form action={resolveVisaReview}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      type="submit"
                      className="rounded-xl px-3.5 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                    >
                      {t.resolve}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
