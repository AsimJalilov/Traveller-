import Link from 'next/link';
import {
  BellRing,
  Crown,
  FileText,
  IdCard,
  LayoutDashboard,
  LogOut,
  Luggage,
  Ticket,
  UserRound,
} from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';
import { isStaff, type AppUser } from '@/lib/auth/session';
import { HeaderNav } from './header-nav';
import { LocaleSwitcher } from './locale-switcher';
import { MobileNav } from './mobile-nav';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';
import { holidaysEnabled } from '@/lib/holidays';

export function SiteHeader({
  locale,
  t,
  user,
}: {
  locale: Locale;
  t: Messages;
  user: AppUser | null;
}) {
  const initial = (user?.displayName ?? user?.email ?? '?').charAt(0).toUpperCase();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-ink-100/80 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={`/${locale}`}
            className="flex shrink-0 items-center gap-2.5 font-bold tracking-tight"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={32} height={32} className="size-8" />
            <span className="text-lg">TravelApp</span>
          </Link>

          <nav
            aria-label={t.nav.tabs.label}
            className="hidden min-w-0 items-center gap-0.5 text-sm font-medium whitespace-nowrap text-ink-500 md:flex"
          >
            <HeaderNav
              items={[
                { href: `/${locale}#destinations`, label: t.nav.map },
                { href: `/${locale}/search`, label: t.nav.search },
                { href: `/${locale}/visa`, label: t.nav.visaHelper },
                { href: `/${locale}/alerts`, label: t.nav.alerts },
                ...(user
                  ? [{ href: `/${locale}/trips`, label: t.nav.trips, icon: 'trips' as const }]
                  : []),
              ]}
              more={[
                ...(holidaysEnabled()
                  ? [{ href: `/${locale}/holidays`, label: t.nav.holidays }]
                  : []),
                ...(discountCodesEnabled()
                  ? [{ href: `/${locale}/discount-codes`, label: t.nav.discountCodes }]
                  : []),
                ...(travelTipsEnabled() ? [{ href: `/${locale}/tips`, label: t.nav.tips }] : []),
                { href: `/${locale}/compensation`, label: t.nav.compensation },
                { href: `/${locale}/buddy`, label: t.nav.buddy },
              ]}
              moreLabel={t.nav.tabs.more}
            />
          </nav>

          <div className="flex shrink-0 items-center gap-1">
            <LocaleSwitcher current={locale} label={t.nav.language} />
            {user ? (
              <details className="relative">
                <summary
                  aria-label={t.nav.profile}
                  className="grid size-11 cursor-pointer list-none place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-bold text-white ring-2 ring-white [&::-webkit-details-marker]:hidden"
                >
                  {initial}
                </summary>
                <div className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-100">
                  <p className="truncate px-3 py-2 text-xs text-ink-500">
                    {user.email ?? user.phone}
                  </p>
                  <Link
                    href={`/${locale}/profile`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <UserRound className="size-4" aria-hidden /> {t.nav.profile}
                  </Link>
                  <Link
                    href={`/${locale}/trips`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <Luggage className="size-4" aria-hidden /> {t.nav.trips}
                  </Link>
                  <Link
                    href={`/${locale}/passport`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <IdCard className="size-4" aria-hidden /> {t.nav.passport}
                  </Link>
                  <Link
                    href={`/${locale}/reminders`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <BellRing className="size-4" aria-hidden /> {t.nav.reminders}
                  </Link>
                  <Link
                    href={`/${locale}/compensation/claims`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <FileText className="size-4" aria-hidden /> {t.nav.claims}
                  </Link>
                  <Link
                    href={`/${locale}/bookings`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <Ticket className="size-4" aria-hidden /> {t.nav.bookings}
                  </Link>
                  <Link
                    href={`/${locale}/premium`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    <Crown className="size-4 text-amber-500" aria-hidden /> {t.nav.premium}
                  </Link>
                  {isStaff(user) && (
                    <Link
                      href={`/${locale}/admin`}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    >
                      <LayoutDashboard className="size-4" aria-hidden /> {t.admin.nav.open}
                    </Link>
                  )}
                  <form action="/auth/sign-out" method="post">
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      type="submit"
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    >
                      <LogOut className="size-4" aria-hidden /> {t.nav.signOut}
                    </button>
                  </form>
                </div>
              </details>
            ) : (
              <Link
                href={`/${locale}/sign-in`}
                className="inline-flex min-h-11 items-center rounded-full bg-ink-900 px-4 text-sm font-semibold text-white transition hover:bg-ink-700"
              >
                {t.nav.signIn}
              </Link>
            )}
          </div>
        </div>
      </header>
      <MobileNav
        locale={locale}
        t={t.nav}
        discountCodes={discountCodesEnabled()}
        holidays={holidaysEnabled()}
        tips={travelTipsEnabled()}
      />
    </>
  );
}
