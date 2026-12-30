'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { ArrowLeft, ChevronDown } from 'lucide-react';

export interface AdminNavLink {
  href: string;
  label: string;
  icon: React.ReactNode;
  count?: number;
  countA11y?: string;
}

/** The section that owns the path: the longest matching href (the dashboard only on itself). */
function currentHref(links: AdminNavLink[], path: string): string | undefined {
  return links
    .filter((l) => path === l.href || path.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/**
 * Admin sections: a sidebar from `lg`; below it one "Bölmələr" button that opens the list in
 * place (closes on navigation and Escape), so the section row never widens the page.
 */
export function AdminNav({
  links,
  backHref,
  backLabel,
  sectionsLabel,
}: {
  links: AdminNavLink[];
  backHref: string;
  backLabel: string;
  sectionsLabel: string;
}) {
  const path = usePathname();
  // Open for the path it was opened on, so navigating closes it without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const listId = useId();
  const current = currentHref(links, path);
  const currentLink = links.find((l) => l.href === current);
  const total = links.reduce((n, l) => n + (l.count ?? 0), 0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenAt(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="px-3 pb-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpenAt(open ? null : path)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-surface px-3.5 text-left text-sm ring-1 ring-ink-200 transition hover:bg-ink-50 lg:hidden"
      >
        <span className="font-semibold text-ink-900">{sectionsLabel}</span>
        {currentLink && (
          <span className="min-w-0 truncate text-ink-500">· {currentLink.label}</span>
        )}
        {!open && total > 0 && (
          <span
            aria-hidden
            className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-on-fill tabular-nums"
          >
            {total}
          </span>
        )}
        <ChevronDown
          className={`ml-auto size-4 shrink-0 text-ink-500 transition ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      <nav
        id={listId}
        aria-label={sectionsLabel}
        className={`${open ? 'grid' : 'hidden'} mt-2 gap-1 sm:grid-cols-2 lg:mt-0 lg:flex lg:flex-col`}
      >
        {links.map(({ href, label, icon, count = 0, countA11y }) => {
          const active = href === current;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              onClick={() => setOpenAt(null)}
              className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium lg:min-h-9 ${
                active
                  ? 'bg-brand-50 text-brand-700 [&_svg]:text-brand-600'
                  : 'text-ink-700 hover:bg-ink-50'
              }`}
            >
              {icon}
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {count > 0 && (
                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-on-fill tabular-nums">
                  <span aria-hidden>{count}</span>
                  {countA11y && <span className="sr-only">{countA11y}</span>}
                </span>
              )}
            </Link>
          );
        })}
        <Link
          href={backHref}
          className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm text-ink-500 hover:bg-ink-50 lg:mt-4 lg:min-h-9"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel}
        </Link>
      </nav>
    </div>
  );
}
