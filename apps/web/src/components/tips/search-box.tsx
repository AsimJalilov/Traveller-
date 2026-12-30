import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { SEARCH_MAX_CHARS } from '@travelapp/core';
import type { TipsT } from './ui';

/**
 * Keyword search as a plain GET form (works without JS; Enter or the button submits). Other
 * filters ride along as hidden fields so a new search keeps them.
 */
export function TipSearchBox({
  t,
  action,
  q,
  keep = {},
  clearHref,
  placeholder,
  compact = false,
  error,
}: {
  t: TipsT;
  action: string;
  q: string | null;
  keep?: Record<string, string | null | undefined>;
  clearHref?: string;
  placeholder?: string;
  compact?: boolean;
  error?: string | null;
}) {
  return (
    <form role="search" action={action} method="get" className="w-full">
      <label
        htmlFor={compact ? 'tips-q-compact' : 'tips-q'}
        className={
          compact
            ? 'sr-only'
            : 'sr-only lg:not-sr-only lg:mb-1.5 lg:block lg:text-sm lg:font-semibold lg:text-ink-700'
        }
      >
        {t.search.label}
      </label>
      {Object.entries(keep).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
          />
          <input
            id={compact ? 'tips-q-compact' : 'tips-q'}
            type="search"
            name="q"
            enterKeyHint="search"
            defaultValue={q ?? ''}
            maxLength={SEARCH_MAX_CHARS}
            placeholder={placeholder ?? t.search.placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'tips-q-error' : undefined}
            className={`block min-h-11 w-full rounded-xl border-0 bg-surface pr-11 pl-9 text-base text-ink-900 ring-1 ring-ink-200 placeholder:text-ink-500 focus:ring-2 focus:ring-brand-600 focus:outline-none [&::-webkit-search-cancel-button]:hidden ${error ? 'ring-rose-600' : ''}`}
          />
          {q && clearHref && (
            <Link
              href={clearHref}
              aria-label={t.search.clear}
              className="absolute top-0 right-0 grid size-11 place-items-center rounded-xl text-ink-500 hover:text-ink-900"
            >
              <X aria-hidden className="size-4" />
            </Link>
          )}
        </div>
        <button
          type="submit"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control bg-tint-soft px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <Search aria-hidden className="size-4 sm:hidden" />
          <span className="sr-only sm:not-sr-only">{t.search.submit}</span>
        </button>
      </div>
      {error && (
        <p id="tips-q-error" className="mt-1.5 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}
    </form>
  );
}
