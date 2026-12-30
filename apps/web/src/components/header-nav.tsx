'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { activeTab, type NavLink, type TabKey } from '@/lib/nav';

const link =
  'inline-flex min-h-11 items-center rounded-full px-3 whitespace-nowrap hover:bg-ink-100 hover:text-label aria-[current]:bg-tint-soft aria-[current]:font-semibold aria-[current]:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint';

/**
 * Desktop header: the five sections on one line (Kəşf et · Viza · Axtarış · Səfərlər ·
 * Qiymətlər). The section of the current page is marked: `page` on the section's own page,
 * `true` on its sub-pages.
 */
export function HeaderNav({ base, tabs }: { base: string; tabs: (NavLink & { key: TabKey })[] }) {
  const pathname = usePathname() ?? base;
  const active = activeTab(pathname, base);
  return (
    <>
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? (pathname === tab.href ? 'page' : 'true') : undefined}
          className={link}
        >
          {tab.label}
        </Link>
      ))}
    </>
  );
}
