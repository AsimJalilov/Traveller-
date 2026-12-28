import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  CalendarHeart,
  FileCheck2,
  FileText,
  Flag,
  IdCard,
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
import { discountCodeRepo, getPrisma, holidayRepo } from '@travelapp/db';
import { requireStaff } from '@/lib/auth/session';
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
  ];

  return (
    <div className="min-h-dvh bg-ink-50 lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-ink-100 bg-white lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:block lg:px-5 lg:py-6">
          <Link
            href={`/${locale}/admin`}
            className="flex items-center gap-2 font-bold tracking-tight"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={28} height={28} className="size-7" />
            <span>{t.title}</span>
          </Link>
          <p className="truncate text-xs text-ink-500 lg:mt-1">{user.email ?? user.phone}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3">
          {links.map(({ href, label, icon: Icon, ...rest }) => {
            const count = 'count' in rest ? (rest.count ?? 0) : 0;
            return (
              <Link
                key={href}
                href={href}
                className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50"
              >
                <Icon className="size-4 text-ink-500" aria-hidden />
                {label}
                {count > 0 && (
                  <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                    <span aria-hidden>{count}</span>
                    <span className="sr-only">
                      {format(admin.discountCodes.navCountA11y, { n: count })}
                    </span>
                  </span>
                )}
              </Link>
            );
          })}
          <Link
            href={`/${locale}`}
            className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-500 hover:bg-ink-50 lg:mt-4"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t.backToSite}
          </Link>
        </nav>
      </aside>
      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
        {children}
      </main>
    </div>
  );
}
