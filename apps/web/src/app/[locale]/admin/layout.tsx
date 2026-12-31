import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BookOpen,
  CalendarHeart,
  FileCheck2,
  FileText,
  Flag,
  IdCard,
  Route,
  Lightbulb,
  LayoutDashboard,
  Plane,
  PlaneLanding,
  Radar,
  RefreshCw,
  Scale,
  ShieldCheck,
  Signpost,
  TicketPercent,
  Umbrella,
} from 'lucide-react';
import { getMessages, isLocale } from '@travelapp/i18n';
import { discountCodeRepo, getPrisma, holidayRepo, travelTipRepo } from '@travelapp/db';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';
import { requireStaff } from '@/lib/auth/session';
import { AdminNav } from '@/components/admin/admin-nav';
import { format } from '@travelapp/i18n';

export async function generateMetadata({
  params,
}: LayoutProps<'/[locale]/admin'>): Promise<Metadata> {
  const { locale } = await params;
  return { title: getMessages(locale).admin.nav.title, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children, params }: LayoutProps<'/[locale]/admin'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireStaff();
  const admin = getMessages(locale).admin;
  const t = admin.nav;
  // Pending codes + open reports (badge); the count is not worth failing the panel for.
  const dcCount = await discountCodeRepo
    .adminCounts(getPrisma())
    .then((c) => c.nav)
    .catch(() => 0);
  // Open reports on shown tips + auto-hidden tips awaiting a look.
  const tipsCount = travelTipsEnabled()
    ? await travelTipRepo
        .adminCounts(getPrisma())
        .then((c) => c.nav)
        .catch(() => 0)
    : 0;
  const holidayReview = await holidayRepo
    .adminNotices(getPrisma())
    .then((n) => n.needsReview)
    .catch(() => 0);
  const links = [
    { href: `/${locale}/admin`, label: t.dashboard, icon: LayoutDashboard },
    { href: `/${locale}/admin/visa-rules`, label: t.visaRules, icon: ShieldCheck },
    { href: `/${locale}/admin/visa-review`, label: admin.visaReview.nav, icon: RefreshCw },
    { href: `/${locale}/admin/guides`, label: t.guides, icon: BookOpen },
    { href: `/${locale}/admin/checklists`, label: t.checklists, icon: FileCheck2 },
    { href: `/${locale}/admin/visa-guides`, label: admin.visaGuide.nav.guides, icon: Signpost },
    { href: `/${locale}/admin/visa-forms`, label: admin.visaGuide.nav.forms, icon: FileText },
    { href: `/${locale}/admin/airports`, label: admin.airports.nav, icon: PlaneLanding },
    { href: `/${locale}/admin/guide-sources`, label: admin.visaGuide.nav.sources, icon: Radar },
    { href: `/${locale}/admin/insurance`, label: admin.insurance.nav, icon: Umbrella },
    { href: `/${locale}/admin/passport-rules`, label: admin.passportRules.nav, icon: IdCard },
    { href: `/${locale}/admin/transit-rules`, label: admin.transitRules.nav, icon: Route },
    {
      href: `/${locale}/admin/holidays`,
      label: getMessages(locale).holidays.admin.nav,
      icon: CalendarHeart,
      count: holidayReview,
    },
    { href: `/${locale}/admin/claims`, label: admin.claims.nav, icon: Scale },
    { href: `/${locale}/admin/airlines`, label: admin.claims.airlinesNav, icon: Plane },
    { href: `/${locale}/admin/reports`, label: admin.reports.nav, icon: Flag },
    {
      href: `/${locale}/admin/discount-codes`,
      label: admin.nav.discountCodes,
      icon: TicketPercent,
      count: dcCount,
    },
    ...(travelTipsEnabled()
      ? [
          {
            href: `/${locale}/admin/tips`,
            label: admin.tips.nav,
            icon: Lightbulb,
            count: tipsCount,
          },
        ]
      : []),
  ];

  return (
    <div className="admin-shell min-h-dvh bg-ink-50 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-ink-100 bg-surface lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:px-5 lg:py-6">
          <Link
            href={`/${locale}/admin`}
            className="flex min-h-11 shrink-0 items-center gap-2 font-bold tracking-tight lg:min-h-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={28} height={28} className="size-7" />
            <span>{t.title}</span>
          </Link>
          <p className="min-w-0 truncate text-xs text-ink-500 lg:mt-1">
            {user.email ?? user.phone}
          </p>
        </div>
        <AdminNav
          links={links.map(({ icon: Icon, ...l }) => ({
            ...l,
            icon: <Icon className="size-4 shrink-0 text-ink-500" aria-hidden />,
            countA11y: l.count
              ? format(admin.discountCodes.navCountA11y, { n: l.count })
              : undefined,
          }))}
          backHref={`/${locale}`}
          backLabel={t.backToSite}
          sectionsLabel={t.sections}
        />
      </aside>
      <main
        id="main"
        className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 break-words sm:px-8 sm:py-8"
      >
        {children}
      </main>
    </div>
  );
}
