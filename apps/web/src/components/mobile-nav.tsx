'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BellRing,
  CalendarHeart,
  Compass,
  FileCheck2,
  IdCard,
  Lightbulb,
  Luggage,
  Menu,
  Plane,
  Search,
  TicketPercent,
  Users,
} from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';

/** Phone-only tab bar: the header links are hidden below md. */
export function MobileNav({
  locale,
  t,
  discountCodes = true,
  holidays = true,
  tips = true,
}: {
  locale: Locale;
  t: Messages['nav'];
  /** Endirim kodları (hidden when the kill switch is off). */
  discountCodes?: boolean;
  /** Bayram təqvimi (HOLIDAYS_ENABLED). */
  holidays?: boolean;
  /** Səyyah məsləhətləri (TRAVEL_TIPS_ENABLED). */
  tips?: boolean;
}) {
  const path = usePathname() ?? `/${locale}`;
  const base = `/${locale}`;
  const tabs = [
    { href: base, label: t.tabs.explore, icon: Compass, active: path === base },
    {
      href: `${base}/search`,
      label: t.tabs.search,
      icon: Search,
      // The fare calendar belongs to Search (no tab of its own).
      active: path.startsWith(`${base}/search`) || path.startsWith(`${base}/calendar`),
    },
    { href: `${base}/visa`, label: t.tabs.visa, icon: FileCheck2 },
    { href: `${base}/alerts`, label: t.tabs.alerts, icon: BellRing },
  ].map((tab) => ({ ...tab, active: tab.active ?? path.startsWith(tab.href) }));
  const more = [
    { href: `${base}/trips`, label: t.trips, icon: Luggage },
    ...(holidays ? [{ href: `${base}/holidays`, label: t.holidays, icon: CalendarHeart }] : []),
    ...(discountCodes
      ? [{ href: `${base}/discount-codes`, label: t.discountCodes, icon: TicketPercent }]
      : []),
    ...(tips ? [{ href: `${base}/tips`, label: t.tips, icon: Lightbulb }] : []),
    { href: `${base}/passport`, label: t.passport, icon: IdCard },
    { href: `${base}/compensation`, label: t.compensation, icon: Plane },
    { href: `${base}/buddy`, label: t.buddy, icon: Users },
  ];
  const moreActive =
    more.some((m) => path.startsWith(m.href)) || path.startsWith(`${base}/expenses`);
  const item =
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-500 aria-[current]:text-brand-700';

  return (
    <nav
      id="mobile-nav"
      aria-label={t.tabs.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="flex">
        {tabs.map(({ href, label, icon: Icon, active }) => (
          <li key={href} className="flex flex-1">
            <Link href={href} aria-current={active ? 'page' : undefined} className={item}>
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
        <li className="flex flex-1">
          <details className="group flex flex-1">
            <summary
              aria-current={moreActive ? 'page' : undefined}
              className={`${item} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
            >
              <Menu className="size-5" aria-hidden />
              {t.tabs.more}
            </summary>
            <ul className="absolute right-2 bottom-full mb-2 w-56 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-100">
              {more.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={path.startsWith(href) ? 'page' : undefined}
                    className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-ink-700 hover:bg-ink-50 aria-[current]:bg-brand-50 aria-[current]:font-semibold aria-[current]:text-brand-700"
                  >
                    <Icon className="size-4" aria-hidden /> {label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </li>
      </ul>
    </nav>
  );
}
