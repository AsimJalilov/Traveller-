import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, EyeOff, ShieldOff } from 'lucide-react';
import { getPrisma, moderationRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  getMessages,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { ReportResolveForm } from '@/components/admin/report-resolve-form';
import { PageTitle, Toast } from '@/components/admin/ui';
import { liftSuspensionAction, unhidePlanAction } from '../actions';

export const dynamic = 'force-dynamic';

type Person = {
  id: string;
  displayName: string | null;
  email: string | null;
  createdAt: Date;
  buddySuspension: { reason: string } | null;
  _count: { reportsAbout: number };
};

function PersonCard({
  title,
  p,
  showSuspension,
  locale,
  reportId,
  t,
}: {
  title: string;
  p: Person;
  showSuspension: boolean;
  locale: Locale;
  reportId: string;
  t: Messages['admin']['reports'];
}) {
  return (
    <section className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
      <h2 className="text-xs font-semibold text-ink-500 uppercase">{title}</h2>
      <p className="mt-1 flex items-center gap-2 font-semibold">
        {p.displayName}
        {p.buddySuspension && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-700 ring-1 ring-rose-200">
            <ShieldOff className="size-3.5" aria-hidden /> {t.detail.suspended}
          </span>
        )}
      </p>
      <p className="text-sm break-all text-ink-700">{p.email}</p>
      <p className="mt-1 text-xs text-ink-500">
        {format(t.detail.memberSince, { date: formatDate(locale, p.createdAt) })}
      </p>
      {showSuspension && (
        <>
          <p className="mt-2 text-sm">
            {format(t.detail.reportsAbout, { count: p._count.reportsAbout })}
          </p>
          {p.buddySuspension && (
            <form action={liftSuspensionAction} className="mt-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={reportId} />
              <input type="hidden" name="userId" value={p.id} />
              <button className="rounded-xl px-3 py-2 text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50">
                {t.unsuspend}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

export default async function AdminReportPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/reports/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.reports;
  const r = await moderationRepo.adminGetReport(getPrisma(), id);
  if (!r) notFound();

  return (
    <>
      <Link
        href={`/${locale}/admin/reports`}
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 hover:text-ink-900"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t.detail.back}
      </Link>
      <PageTitle title={m.buddy.report.reasons[r.reason]} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="-mt-3 mb-5 text-sm text-ink-500">
        {`${formatDate(locale, r.createdAt)} · ${t.tabs[r.status]}`}
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <PersonCard
          title={t.detail.target}
          p={r.target}
          showSuspension
          locale={locale}
          reportId={r.id}
          t={t}
        />
        <PersonCard
          title={t.detail.reporter}
          p={r.reporter}
          showSuspension={false}
          locale={locale}
          reportId={r.id}
          t={t}
        />
      </div>

      <section className="mt-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <h2 className="text-xs font-semibold text-ink-500 uppercase">{t.detail.details}</h2>
        <p className="mt-1 text-sm whitespace-pre-line">{r.details ?? t.detail.noDetails}</p>
      </section>

      {r.plan && (
        <section className="mt-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
          <h2 className="text-xs font-semibold text-ink-500 uppercase">{t.detail.plan}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold">
            {r.plan.city
              ? `${r.plan.city}, ${regionName(locale, r.plan.destinationCode)}`
              : regionName(locale, r.plan.destinationCode)}
            {r.plan.hiddenAt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800 ring-1 ring-amber-200">
                <EyeOff className="size-3.5" aria-hidden />
                {r.plan.hiddenReason === 'auto' ? t.detail.autoHidden : t.detail.hidden}
              </span>
            )}
          </p>
          <p className="mt-2 text-sm whitespace-pre-line text-ink-700">{r.plan.description}</p>
          {r.plan.hiddenAt && (
            <form action={unhidePlanAction} className="mt-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="planId" value={r.plan.id} />
              <button className="rounded-xl px-3 py-2 text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50">
                {t.unhide}
              </button>
            </form>
          )}
        </section>
      )}

      <section className="mt-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <h2 className="mb-3 font-semibold">
          {r.status === 'open' ? t.resolve.title : t.detail.resolution}
        </h2>
        {r.status === 'open' ? (
          <ReportResolveForm locale={locale} id={r.id} hasPlan={!!r.plan} t={t} />
        ) : (
          <p className="text-sm">
            {`${t.tabs[r.status]} · ${r.resolvedAt ? formatDate(locale, r.resolvedAt) : ''}`}
            <span className="mt-1 block whitespace-pre-line text-ink-700">{r.resolutionNote}</span>
          </p>
        )}
      </section>
    </>
  );
}
