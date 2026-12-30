'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BellRing, Compass, FileCheck2, Luggage, Search, type LucideIcon } from 'lucide-react';
import { activeTab, type NavLink, type TabKey } from '@/lib/nav';

const ICONS: Record<TabKey, LucideIcon> = {
  explore: Compass,
  visa: FileCheck2,
  search: Search,
  trips: Luggage,
  alerts: BellRing,
};

/**
 * Phone tab bar (below md): the same five sections as the header and the app. No "More" tab:
 * the other features are rows in Bələdçilər on Kəşf et; the profile is the avatar in the top bar.
 */
export function MobileNav({
  base,
  label,
  tabs,
}: {
  base: string;
  label: string;
  tabs: (NavLink & { key: TabKey })[];
}) {
  const path = usePathname() ?? base;
  const active = activeTab(path, base);
  return (
    <nav
      id="mobile-nav"
      aria-label={label}
      className="bar-material fixed inset-x-0 bottom-0 z-30 border-t border-separator pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {tabs.map(({ key, href, label: text }) => {
          const Icon = ICONS[key];
          const on = active === key;
          return (
            <li key={key} className="flex min-w-0 flex-1">
              <Link
                href={href}
                aria-current={on ? (path === href ? 'page' : 'true') : undefined}
                className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] leading-[13px] font-medium text-ink-500 aria-[current]:text-brand-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
              >
                <Icon className="size-6" strokeWidth={on ? 2.25 : 1.75} aria-hidden />
                <span className="max-w-full truncate">{text}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
