import Link from 'next/link';
import { Globe } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, type Locale } from '@travelapp/i18n';

/** Works without JavaScript: a native <details> menu of plain links. */
export function LocaleSwitcher({ current, label }: { current: Locale; label: string }) {
  return (
    <details className="group relative">
      <summary
        aria-label={label}
        className="flex cursor-pointer list-none items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-100 [&::-webkit-details-marker]:hidden"
      >
        <Globe className="size-4" aria-hidden />
        <span className="uppercase">{current}</span>
      </summary>
      <ul className="absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-100">
        {LOCALES.map((l) => (
          <li key={l}>
            <Link
              href={`/${l}`}
              hrefLang={l}
              aria-current={l === current ? 'true' : undefined}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50 aria-[current]:bg-brand-50 aria-[current]:font-semibold aria-[current]:text-brand-700"
            >
              {LOCALE_LABELS[l]}
              <span className="text-xs uppercase text-ink-400">{l}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
