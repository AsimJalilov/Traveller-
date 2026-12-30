'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Globe, Languages, LayoutGrid, MapPin } from 'lucide-react';
import { TRAVEL_TIP_CATEGORIES, TRAVEL_TIP_LANGUAGES } from '@travelapp/core';
import { plural, type Locale } from '@travelapp/i18n';
import { tipsHref } from '@/lib/travel-tips-href';
import { TIP_CATEGORY_ICONS, chipCls, type TipsT } from './ui';

export interface TipFilterState {
  country: string | null;
  city: string | null;
  category: string | null;
  lang: string | null;
  q: string | null;
  sortParam: string | null;
}

/** Where the list lives; `withCountry` keeps `?country=` (section page). */
export interface ListBase {
  base: string;
  withCountry: boolean;
}

const mk = (b: ListBase) => (p: Partial<TipFilterState>) => tipsHref(b.base, p, b.withCountry);

/** A sideways-scrolling chip row in its own box on phones, wrapping from `sm`. */
function ChipRow({
  label,
  children,
  vertical = false,
}: {
  label: string;
  children: React.ReactNode;
  vertical?: boolean;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector('[aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);
  return (
    <nav aria-label={label} className="relative -mx-4 sm:mx-0">
      <ul
        ref={ref}
        className={`flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap sm:overflow-visible sm:px-0 ${vertical ? 'lg:flex-col lg:items-stretch' : ''}`}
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

const keep = (f: TipFilterState): Partial<TipFilterState> => ({ ...f });

export function TipCategoryChips({
  t,
  f,
  list,
  vertical = false,
}: {
  t: TipsT;
  f: TipFilterState;
  list: ListBase;
  vertical?: boolean;
}) {
  const href = mk(list);
  return (
    <ChipRow label={t.categoriesLabel} vertical={vertical}>
      {(['all', ...TRAVEL_TIP_CATEGORIES] as const).map((c) => {
        const Icon = TIP_CATEGORY_ICONS[c] ?? LayoutGrid;
        const current = c === 'all' ? !f.category : f.category === c;
        return (
          <li key={c}>
            <Link
              href={href({ ...keep(f), category: c === 'all' ? null : c })}
              aria-current={current ? 'page' : undefined}
              className={`${chipCls} ${vertical ? 'lg:w-full lg:justify-start' : ''}`}
            >
              <Icon aria-hidden className="size-4" />
              {c === 'all' ? t.filters.allCategories : t.categories[c]}
            </Link>
          </li>
        );
      })}
    </ChipRow>
  );
}

export function TipLanguageChips({ t, f, list }: { t: TipsT; f: TipFilterState; list: ListBase }) {
  const href = mk(list);
  return (
    <ChipRow label={t.languagesLabel}>
      {(['all', ...TRAVEL_TIP_LANGUAGES] as const).map((l) => (
        <li key={l}>
          <Link
            href={href({ ...keep(f), lang: l === 'all' ? null : l })}
            aria-current={(l === 'all' ? !f.lang : f.lang === l) ? 'page' : undefined}
            className={chipCls}
          >
            {l === 'all' && <Languages aria-hidden className="size-4" />}
            {l === 'all' ? t.filters.allLanguages : t.languages[l]}
          </Link>
        </li>
      ))}
    </ChipRow>
  );
}

export interface CityChip {
  key: string;
  label: string;
  count: number;
}

/** Top city chips (with counts) + "Digər şəhərlər" (a small search over all city names). */
export function TipCityChips({
  t,
  locale,
  f,
  list,
  top,
  all,
}: {
  t: TipsT;
  locale: Locale;
  f: TipFilterState;
  list: ListBase;
  top: CityChip[];
  all: CityChip[];
}) {
  const href = mk(list);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const chosen = f.city ? all.find((c) => c.key === f.city) : null;
  const shown = chosen && !top.some((c) => c.key === chosen.key) ? [...top, chosen] : top;
  const matches = text.trim()
    ? all.filter((c) => c.label.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8)
    : [];
  if (!all.length) return null;
  return (
    <div>
      <ChipRow label={t.citiesLabel}>
        <li>
          <Link
            href={href({ ...keep(f), city: null })}
            aria-current={!f.city ? 'page' : undefined}
            className={chipCls}
          >
            <MapPin aria-hidden className="size-4" />
            {t.filters.allCities}
          </Link>
        </li>
        {shown.map((c) => (
          <li key={c.key}>
            <Link
              href={href({ ...keep(f), city: c.key })}
              aria-current={f.city === c.key ? 'page' : undefined}
              aria-label={plural(locale, t.filters.cityChipA11y, c.count).replace(
                '{city}',
                c.label,
              )}
              className={chipCls}
            >
              {c.label}
              <span className="text-xs opacity-80">{c.count}</span>
            </Link>
          </li>
        ))}
        {all.length > top.length && (
          <li>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className={chipCls}
            >
              {t.filters.otherCities}
            </button>
          </li>
        )}
      </ChipRow>
      {open && (
        <div className="mt-2 max-w-sm">
          <label htmlFor="tips-city-search" className="sr-only">
            {t.filters.otherCitiesPlaceholder}
          </label>
          <input
            id="tips-city-search"
            type="search"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.filters.otherCitiesPlaceholder}
            className="block min-h-11 w-full rounded-xl border-0 bg-surface px-3 text-base ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none"
          />
          {matches.length > 0 && (
            <ul className="mt-1 rounded-xl bg-surface p-1 shadow-soft ring-1 ring-ink-100">
              {matches.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => router.push(href({ ...keep(f), city: c.key }))}
                    className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-ink-50"
                  >
                    {c.label}
                    <span className="text-xs text-ink-500">{c.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Sort and country selects: each change navigates (a plain link list would not fit here). */
export function TipSelect({
  id,
  label,
  value,
  options,
  icon = false,
}: {
  id: string;
  label: string;
  value: string;
  /** Each option carries the URL it opens. */
  options: { value: string; label: string; href: string }[];
  icon?: boolean;
}) {
  const router = useRouter();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink-700">
        {label}
      </label>
      <div className="relative">
        {icon && (
          <Globe
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500"
          />
        )}
        <select
          id={id}
          value={value}
          onChange={(e) => {
            const o = options.find((x) => x.value === e.target.value);
            if (o) router.push(o.href);
          }}
          className={`block min-h-11 w-full rounded-xl border-0 bg-surface pr-8 text-base text-ink-900 ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none ${icon ? 'pl-9' : 'pl-3'}`}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
