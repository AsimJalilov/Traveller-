'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DISCOUNT_CODE_CATEGORIES, DISCOUNT_SORTS } from '@travelapp/core';
import { plural, type Locale } from '@travelapp/i18n';
import type { DcT } from './code-card';
import { CATEGORY_ICONS } from './ui';

const chip =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap ring-1 ring-ink-200 bg-surface text-ink-700 hover:bg-ink-50 aria-[current=page]:bg-brand-600 aria-[current=page]:text-on-fill aria-[current=page]:ring-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

interface Filters {
  category: string | null;
  brand: string | null;
  q: string | null;
  sort: string;
}

function href(locale: string, f: Partial<Filters>) {
  const q = new URLSearchParams();
  if (f.category) q.set('category', f.category);
  if (f.category && f.brand) q.set('brand', f.brand);
  if (f.q) q.set('q', f.q);
  if (f.sort && f.sort !== 'best') q.set('sort', f.sort);
  const s = q.toString();
  return `/${locale}/discount-codes${s ? `?${s}` : ''}`;
}

/** A sideways-scrolling chip row in its own box (the page itself never scrolls sideways). */
function ChipRow({
  label,
  children,
  small = false,
}: {
  label: string;
  children: React.ReactNode;
  small?: boolean;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Keep the chosen chip in view.
    ref.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);
  return (
    <nav aria-label={label} className="relative -mx-4 sm:mx-0">
      <ul
        ref={ref}
        className={`flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap sm:overflow-visible sm:px-0 ${small ? '[&_a]:text-[13px]' : ''}`}
      >
        {children}
      </ul>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-ink-50 sm:hidden"
      />
    </nav>
  );
}

export function CategoryFilter({ t, locale, f }: { t: DcT; locale: Locale; f: Filters }) {
  return (
    <ChipRow label={t.categoriesLabel}>
      {(['all', ...DISCOUNT_CODE_CATEGORIES] as const).map((c) => {
        const Icon = CATEGORY_ICONS[c] ?? Search;
        const current = c === 'all' ? !f.category : f.category === c;
        return (
          <li key={c}>
            <Link
              href={href(locale, { category: c === 'all' ? null : c, q: f.q, sort: f.sort })}
              aria-current={current ? 'page' : undefined}
              className={chip}
            >
              <Icon aria-hidden className="size-4" />
              {t.categories[c]}
            </Link>
          </li>
        );
      })}
    </ChipRow>
  );
}

export function BrandFilter({
  t,
  locale,
  f,
  brands,
}: {
  t: DcT;
  locale: Locale;
  f: Filters;
  brands: { key: string; label: string; count: number }[];
}) {
  return (
    <ChipRow label={t.brandsLabel} small>
      <li>
        <Link
          href={href(locale, { ...f, brand: null })}
          aria-current={!f.brand ? 'page' : undefined}
          className={`${chip} px-3`}
        >
          {t.allBrands}
        </Link>
      </li>
      {brands.map((b) => {
        const a11y = plural(locale, t.brandChipA11y, b.count, { brand: b.label });
        return (
          <li key={b.key}>
            <Link
              href={href(locale, { ...f, brand: b.key })}
              aria-current={f.brand === b.key ? 'page' : undefined}
              aria-label={a11y}
              title={b.label}
              className={`${chip} px-3`}
            >
              <span className="max-w-[20ch] truncate">{b.label}</span>
              <span aria-hidden className="tabular-nums opacity-80">
                · {b.count}
              </span>
            </Link>
          </li>
        );
      })}
    </ChipRow>
  );
}

/** Search (Enter or a 400 ms pause sets ?q=) and sort (?sort=). Works as a plain GET form without JS. */
export function SearchSort({ t, locale, f }: { t: DcT; locale: Locale; f: Filters }) {
  const router = useRouter();
  const [q, setQ] = useState(f.q ?? '');
  const first = useRef(true);
  const searchId = useId();
  const sortId = useId();
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const x = setTimeout(() => {
      if ((f.q ?? '') !== q.trim())
        router.replace(href(locale, { ...f, brand: f.brand, q: q.trim() || null }), {
          scroll: false,
        });
    }, 400);
    return () => clearTimeout(x);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form
      action={`/${locale}/discount-codes`}
      method="get"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.replace(href(locale, { ...f, q: q.trim() || null }), { scroll: false });
      }}
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      {f.category && <input type="hidden" name="category" value={f.category} />}
      {f.category && f.brand && <input type="hidden" name="brand" value={f.brand} />}
      <div className="min-w-0 flex-1 sm:max-w-md">
        <label htmlFor={searchId} className="block text-sm font-medium text-ink-700">
          {t.searchLabel}
        </label>
        <div className="relative mt-1.5">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
          />
          <input
            id={searchId}
            type="search"
            name="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.searchPlaceholder}
            maxLength={80}
            autoComplete="off"
            className="block min-h-11 w-full rounded-xl border-0 bg-surface pr-3 pl-9 text-base text-ink-900 ring-1 ring-ink-200 placeholder:text-ink-500 focus:ring-2 focus:ring-brand-600 focus:outline-none"
          />
        </div>
      </div>
      <div>
        <label htmlFor={sortId} className="block text-sm font-medium text-ink-700">
          {t.sortLabel}
        </label>
        <select
          id={sortId}
          name="sort"
          value={f.sort}
          onChange={(e) =>
            router.replace(href(locale, { ...f, sort: e.target.value }), { scroll: false })
          }
          className="mt-1.5 block min-h-11 w-full rounded-xl border-0 bg-surface px-3 text-base text-ink-900 ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none sm:w-56"
        >
          {DISCOUNT_SORTS.map((s) => (
            <option key={s} value={s}>
              {t.sort[s]}
            </option>
          ))}
        </select>
      </div>
      <noscript>
        <button
          type="submit"
          className="min-h-11 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill"
        >
          {t.searchSubmit}
        </button>
      </noscript>
    </form>
  );
}
