import Link from 'next/link';
import { Crown, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';
import { isStaff, type AppUser } from '@/lib/auth/session';
import { mainTabs } from '@/lib/nav';
import { HeaderNav } from './header-nav';
import { LocaleSwitcher } from './locale-switcher';
import { MobileNav } from './mobile-nav';
import { ButtonLink } from './ui/button';
import { MenuButton, MenuLink, OverflowMenu } from './ui/overflow-menu';

/**
 * Top bar on every page: logo, the five sections (from md; a tab bar below md), language and
 * the account: avatar menu (Profil, Premium, Admin for staff, Çıxış) or "Daxil ol".
 */
export function SiteHeader({
  locale,
  t,
  user,
}: {
  locale: Locale;
  t: Messages;
  user: AppUser | null;
}) {
  const base = `/${locale}`;
  const tabs = mainTabs(base, t.nav);
  const initial = (user?.displayName ?? user?.email ?? '?').charAt(0).toUpperCase();
  return (
    <>
      <header className="bar-material sticky top-0 z-30 border-b border-separator">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href={base}
            className="flex min-h-11 shrink-0 items-center gap-2.5 font-display font-bold tracking-tight"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={32} height={32} className="size-8" />
            <span className="text-lg">TravelApp</span>
          </Link>

          <nav
            aria-label={t.nav.tabs.label}
            className="hidden min-w-0 items-center gap-0.5 text-subhead font-medium whitespace-nowrap text-secondary-label md:flex"
          >
            <HeaderNav base={base} tabs={tabs} />
          </nav>

          <div className="flex shrink-0 items-center gap-1">
            <LocaleSwitcher current={locale} label={t.nav.language} />
            {user ? (
              <OverflowMenu
                label={t.nav.profile}
                trigger={initial}
                triggerClassName="grid size-11 cursor-pointer place-items-center rounded-full bg-tint text-subhead font-bold text-on-fill ring-2 ring-surface hover:bg-tint-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
                header={user.email ?? user.phone}
              >
                <MenuLink href={`${base}/profile`}>
                  <UserRound className="size-5 text-ink-500" aria-hidden /> {t.nav.profile}
                </MenuLink>
                <MenuLink href={`${base}/premium`}>
                  <Crown className="size-5 text-ink-500" aria-hidden /> {t.nav.premium}
                </MenuLink>
                {isStaff(user) && (
                  <MenuLink href={`${base}/admin`}>
                    <LayoutDashboard className="size-5 text-ink-500" aria-hidden />{' '}
                    {t.admin.nav.open}
                  </MenuLink>
                )}
                <form action="/auth/sign-out" method="post">
                  <input type="hidden" name="locale" value={locale} />
                  <MenuButton type="submit">
                    <LogOut className="size-5 text-ink-500" aria-hidden /> {t.nav.signOut}
                  </MenuButton>
                </form>
              </OverflowMenu>
            ) : (
              <ButtonLink href={`${base}/sign-in`} className="rounded-full">
                {t.nav.signIn}
              </ButtonLink>
            )}
          </div>
        </div>
      </header>
      <MobileNav base={base} label={t.nav.tabs.label} tabs={tabs} />
    </>
  );
}
