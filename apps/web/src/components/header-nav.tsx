'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Luggage } from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon?: 'trips';
}

const link =
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 whitespace-nowrap hover:bg-ink-100 hover:text-ink-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

/**
 * Desktop header links on one line: the main sections, then "More" (a disclosure that closes on
 * Escape and outside click) for the rest. The current section gets aria-current="page".
 */
export function HeaderNav({
  items,
  more,
  moreLabel,
}: {
  items: NavItem[];
  more: NavItem[];
  moreLabel: string;
}) {
  const pathname = usePathname() ?? '';
  const current = (href: string) =>
    !href.includes('#') && (pathname === href || pathname.startsWith(`${href}/`))
      ? ('page' as const)
      : undefined;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const moreActive = more.some((m) => current(m.href));
  return (
    <>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={current(i.href)} className={link}>
          {i.icon === 'trips' && <Luggage className="size-4" aria-hidden />}
          {i.label}
        </Link>
      ))}
      <div ref={root} className="relative">
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className={`${link} ${moreActive ? 'text-brand-700' : ''}`}
        >
          {moreLabel}
          <ChevronDown
            aria-hidden
            className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
        <div
          id={panelId}
          hidden={!open}
          className="absolute right-0 z-30 mt-2 w-56 rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-100"
        >
          {more.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              aria-current={current(m.href)}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 text-sm text-ink-700 hover:bg-ink-50 aria-[current=page]:bg-brand-50 aria-[current=page]:font-semibold aria-[current=page]:text-brand-700"
            >
              {m.label}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
