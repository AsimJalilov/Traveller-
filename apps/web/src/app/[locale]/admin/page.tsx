import Link from 'next/link';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  adminRepo,
  checklistRepo,
  claimRepo,
  getPrisma,
  insuranceRepo,
  moderationRepo,
  passportRepo,
  airportRepo,
  transitRepo,
  visaRefreshRepo,
} from '@travelapp/db';
import { format, formatNumber, getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';
import { HolidayNotices } from './holidays/shared';

export const dynamic = 'force-dynamic';

export default async function AdminDashboard({ params }: PageProps<'/[locale]/admin'>) {
  const locale = (await params).locale as Locale;
  const m = getMessages(locale);
  const t = m.admin;
  const [s, cl, claims, reports, review, ins, pr, ap, tr, hol] = await Promise.all([
    adminRepo.adminStats(getPrisma()),
    checklistRepo.checklistStats(getPrisma()),
    claimRepo.adminClaimCounts(getPrisma()),
    moderationRepo.adminReportCounts(getPrisma()),
    visaRefreshRepo.countOpenReviewItems(getPrisma()),
    insuranceRepo.requirementStats(getPrisma()),
    passportRepo.ruleStats(getPrisma()),
    airportRepo.airportStats(getPrisma()),
    transitRepo.transitRuleStats(getPrisma()),
    getPrisma()
      .holidayPeriod.groupBy({ by: ['status'], _count: { _all: true } })
      .catch(() => []),
  ]);
  const holCount = (st: string) => hol.find((x) => x.status === st)?._count._all ?? 0;
  const openClaims =
    (claims.submitted ?? 0) +
    (claims.airline_replied ?? 0) +
    (claims.escalated ?? 0) +
    (claims.paid ?? 0);
  const cards = [
    { label: t.dashboard.rules, value: s.rules, href: `/${locale}/admin/visa-rules` },
    {
      label: t.dashboard.staleRules,
      value: s.staleRules,
      href: `/${locale}/admin/visa-rules?stale=1`,
      warn: s.staleRules > 0,
    },
    {
      label: t.visaReview.openTitle,
      value: review,
      href: `/${locale}/admin/visa-review`,
      warn: review > 0,
    },
    { label: t.dashboard.guides, value: s.guides, href: `/${locale}/admin/guides` },
    {
      label: t.dashboard.staleGuides,
      value: s.staleGuides,
      href: `/${locale}/admin/guides`,
      warn: s.staleGuides > 0,
    },
    { label: t.dashboard.checklists, value: cl.total, href: `/${locale}/admin/checklists` },
    {
      label: t.dashboard.staleChecklists,
      value: cl.stale,
      href: `/${locale}/admin/checklists`,
      warn: cl.stale > 0,
    },
    {
      label: t.insurance.dashboard,
      value: ins.stale,
      href: `/${locale}/admin/insurance`,
      warn: ins.stale > 0,
    },
    {
      label: format(t.passportRules.dashboard, { drafts: pr.drafts, stale: pr.stale }),
      value: pr.stale,
      href: `/${locale}/admin/passport-rules`,
      warn: pr.stale > 0,
    },
    {
      label: format(t.transitRules.dashboard, {
        drafts: tr.drafts,
        stale: tr.stale,
        flags: tr.sourceFlags,
      }),
      value: tr.stale + tr.sourceFlags,
      href: `/${locale}/admin/transit-rules`,
      warn: tr.stale + tr.sourceFlags > 0,
    },
    {
      label: format(t.airports.tile, {
        route: ap.routeCheck,
        review: ap.review,
        published: ap.published,
        total: ap.total,
      }),
      value: ap.routeCheck + ap.review,
      href: `/${locale}/admin/airports`,
      warn: ap.routeCheck + ap.review > 0,
    },
    {
      label: format(m.holidays.admin.tile, {
        drafts: holCount('draft'),
        published: holCount('published'),
      }),
      value: holCount('draft'),
      href: `/${locale}/admin/holidays`,
      warn: false,
    },
    { label: t.claims.nav, value: openClaims, href: `/${locale}/admin/claims` },
    {
      label: m.claim.status.needs_contact,
      value: claims.needs_contact ?? 0,
      href: `/${locale}/admin/claims?status=needs_contact`,
      warn: (claims.needs_contact ?? 0) > 0,
    },
    {
      label: t.reports.card,
      value: reports.open,
      href: `/${locale}/admin/reports`,
      warn: reports.open > 0,
    },
    { label: t.dashboard.users, value: s.users },
  ];
  const anyStale = s.staleRules + s.staleGuides + cl.stale + ins.stale + pr.stale > 0;

  return (
    <>
      <PageTitle title={t.dashboard.title} />
      <HolidayNotices t={m} locale={locale} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map((c) => {
          const body = (
            <>
              <span
                className={`text-3xl font-extrabold tracking-tight ${c.warn ? 'text-amber-600' : ''}`}
              >
                {formatNumber(locale, c.value)}
              </span>
              <span className="mt-1 block text-sm text-ink-500">{c.label}</span>
            </>
          );
          const cls = `block rounded-2xl bg-surface p-5 shadow-soft ring-1 ${c.warn ? 'ring-amber-200' : 'ring-ink-100'}`;
          return (
            <li key={c.label}>
              {c.href ? (
                <Link href={c.href} className={`${cls} transition hover:shadow-lift`}>
                  {body}
                </Link>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>

      {anyStale ? (
        <section className="mt-6 flex flex-col gap-4 rounded-2xl bg-amber-50 p-6 ring-1 ring-amber-200 sm:flex-row sm:items-center">
          <AlertTriangle className="size-8 shrink-0 text-amber-600" aria-hidden />
          <div className="flex-1">
            <h2 className="font-semibold text-amber-900">{t.dashboard.needsAttention}</h2>
            <p className="mt-1 text-sm text-amber-800">{t.dashboard.needsAttentionText}</p>
          </div>
          <Link
            href={`/${locale}/admin/visa-rules?stale=1`}
            className="inline-flex min-h-11 items-center rounded-xl bg-amber-700 px-4 text-sm font-semibold text-on-fill hover:bg-amber-800"
          >
            {t.dashboard.reviewNow}
          </Link>
        </section>
      ) : (
        <p className="mt-6 flex items-center gap-3 rounded-2xl bg-emerald-50 p-6 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-6 text-emerald-600" aria-hidden />
          {t.dashboard.allGood}
        </p>
      )}
    </>
  );
}
