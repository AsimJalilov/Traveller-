'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Globe } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, switchLocalePath, type Locale } from '@travelapp/i18n';

/** Keeps the user on the same page when switching language. Works without JS (plain links in <details>). */
export function LocaleSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname() ?? `/${current}`;
  return (
    <details className="group relative">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-700 transition hover:bg-ink-100 [&::-webkit-details-marker]:hidden">
        <Globe className="size-4" aria-hidden />
        <span className="sr-only">{label}: </span>
        <span className="uppercase">{current}</span>
      </summary>
      <ul className="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-2xl bg-surface p-1.5 shadow-lift ring-1 ring-ink-100">
        {LOCALES.map((l) => (
          <li key={l}>
            <Link
              href={switchLocalePath(pathname, l)}
              hrefLang={l}
              lang={l}
              aria-current={l === current ? 'true' : undefined}
              className="flex min-h-11 items-center justify-between rounded-xl px-3 text-sm text-ink-700 hover:bg-ink-50 aria-[current]:bg-brand-50 aria-[current]:font-semibold aria-[current]:text-brand-700"
            >
              {LOCALE_LABELS[l]}
              <span className="text-xs text-ink-500 uppercase">{l}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
