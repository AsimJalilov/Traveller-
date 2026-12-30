'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Pencil, Route, StickyNote, Trash2 } from 'lucide-react';
import { format, type Locale, type Messages } from '@travelapp/i18n';
import { GuideStatusPills } from './guide-pills';

type T = Messages['admin']['airports'];
type Review = 'source_changed' | 'source_unreachable' | 'stale' | null;

export interface AdminAirportItem {
  code: string;
  cityCode: string;
  countryCode: string;
  countryName: string;
  name: string;
  city: string;
  /** Code, city code, names and country in every language (search). */
  searchText: string;
  status: 'draft' | 'published';
  review: Review;
  hasPublished: boolean;
  neverVerified: boolean;
  adminNote: string | null;
  routeCheck: 'needed' | 'confirmed' | null;
  /** Seeded from the owner's Europe list (guide content pending). */
  europeList: boolean;
  transportCount: number;
  transit: 'verified' | 'draft' | 'none';
  updatedAt: string;
}

const FILTERS = ['all', 'routeCheck', 'draft', 'published', 'review', 'europe'] as const;
type Filter = (typeof FILTERS)[number];
const SORTS = ['attention', 'code', 'country', 'updated'] as const;
type Sort = (typeof SORTS)[number];

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i');

const matches: Record<Filter, (a: AdminAirportItem) => boolean> = {
  all: () => true,
  routeCheck: (a) => a.routeCheck === 'needed',
  draft: (a) => !a.hasPublished,
  published: (a) => a.hasPublished,
  review: (a) => !!a.review,
  europe: (a) => a.europeList,
};

function attentionRank(a: AdminAirportItem) {
  if (a.routeCheck === 'needed') return 0;
  if (a.review === 'source_changed') return 1;
  if (a.review === 'source_unreachable') return 2;
  if (a.review === 'stale') return 3;
  if (!a.hasPublished) return 4;
  return 5;
}

/**
 * The admin airport list: instant client search / filter / sort (kept in `?q=&f=&sort=`),
 * row checkboxes and a bulk bar for AZAL route checks and deletes. Without JS the checkboxes
 * still post to the same action (noscript buttons).
 */
export function AirportAdminList({
  locale,
  t,
  tg,
  items,
  action,
  initial,
  toast,
  skipped,
  notDeleted,
}: {
  locale: Locale;
  t: T;
  tg: Messages['admin']['visaGuide'];
  items: AdminAirportItem[];
  action: (form: FormData) => Promise<void>;
  initial: { q: string; f: string; sort: string };
  toast: string | null;
  skipped: string;
  notDeleted: { code: string; why: string }[];
}) {
  const [q, setQ] = useState(initial.q);
  const [filter, setFilter] = useState<Filter>(
    (FILTERS as readonly string[]).includes(initial.f) ? (initial.f as Filter) : 'all',
  );
  const [sort, setSort] = useState<Sort>(
    (SORTS as readonly string[]).includes(initial.sort) ? (initial.sort as Sort) : 'attention',
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<{ op: 'confirm' | 'delete'; codes: string[] } | null>(
    null,
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // Keep the view in the URL so reloads and shared links show the same list.
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (filter !== 'all') p.set('f', filter);
    if (sort !== 'attention') p.set('sort', sort);
    const qs = p.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [q, filter, sort]);

  // "/" focuses the search field (desktop shortcut).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (pending && !d.open) d.showModal();
    if (!pending && d.open) d.close();
  }, [pending]);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f, items.filter(matches[f]).length])),
    [items],
  ) as Record<Filter, number>;

  const shown = useMemo(() => {
    const needle = fold(q.trim());
    const list = items.filter(
      (a) => matches[filter](a) && (!needle || fold(a.searchText).includes(needle)),
    );
    const byCode = (x: AdminAirportItem, y: AdminAirportItem) => x.code.localeCompare(y.code);
    return [...list].sort((x, y) =>
      sort === 'code'
        ? byCode(x, y)
        : sort === 'country'
          ? x.countryName.localeCompare(y.countryName, locale) || byCode(x, y)
          : sort === 'updated'
            ? y.updatedAt.localeCompare(x.updatedAt)
            : attentionRank(x) - attentionRank(y) || byCode(x, y),
    );
  }, [items, q, filter, sort, locale]);

  const shownCodes = shown.map((a) => a.code);
  const allShownSelected = shownCodes.length > 0 && shownCodes.every((c) => selected.has(c));
  const toggle = (code: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(code);
    else next.delete(code);
    setSelected(next);
  };
  const open = (op: 'confirm' | 'delete', codes: string[], trigger: HTMLElement) => {
    triggerRef.current = trigger;
    setPending({ op, codes });
  };
  const closeDialog = () => {
    setPending(null);
    triggerRef.current?.focus();
  };
  const listCodes = (codes: string[]) =>
    codes.length > 20
      ? `${codes.slice(0, 20).join(', ')} ${format(t.more, { k: codes.length - 20 })}`
      : codes.join(', ');
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="q" value={q} />
      <input type="hidden" name="f" value={filter === 'all' ? '' : filter} />
      <input type="hidden" name="sort" value={sort === 'attention' ? '' : sort} />
    </>
  );
  const btn =
    'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ring-1';
  const contentState = (a: AdminAirportItem) =>
    format(t.content, { t: a.transportCount, state: t.transitState[a.transit] });

  return (
    <div>
      {toast && (
        <div
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200"
        >
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4" aria-hidden />
            {toast}
          </p>
          {skipped && (
            <p className="mt-1 pl-6">
              {t.skipped}: {skipped.split(',').join(', ')}
            </p>
          )}
          {notDeleted.length > 0 && (
            <div className="mt-1 pl-6">
              <p className="font-semibold">{t.notDeleted}</p>
              <ul className="list-disc pl-5">
                {notDeleted.map((n) => (
                  <li key={n.code}>
                    {n.code} — {n.why}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Counters (also on the dashboard tile) */}
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ['routeCheck', format(t.counters.route, { n: counts.routeCheck })],
            ['review', format(t.counters.review, { n: counts.review })],
            ['published', format(t.counters.published, { n: counts.published, total: counts.all })],
          ] as const
        ).map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`${btn} bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="z-10 mb-3 space-y-3 bg-ink-50 py-2 lg:sticky lg:top-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1 text-sm font-medium text-ink-700">
            {t.search}
            <input
              ref={searchRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`${t.searchPlaceholder} (/)`}
              className="mt-1.5 block min-h-11 w-full rounded-xl border-0 bg-surface px-3.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </label>
          <label className="block text-sm font-medium text-ink-700">
            {t.sort.label}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="mt-1.5 block min-h-11 rounded-xl border-0 bg-surface px-3 text-sm ring-1 ring-ink-200"
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t.sort[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-current={filter === f ? 'true' : undefined}
              onClick={() => setFilter(f)}
              className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ring-1 ${
                filter === f
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-200 hover:bg-brand-50'
              }`}
            >
              {t.filter[f]} <span className="tabular-nums">{`(${counts[f]})`}</span>
            </button>
          ))}
        </div>
        <p aria-live="polite" className="text-sm text-ink-500">
          {format(t.shown, { n: shown.length })}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          <p>{t.empty}</p>
          <Link
            href={`/${locale}/admin/airports/new`}
            className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-600 hover:underline"
          >
            {t.add}
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {filter === 'routeCheck' && !q ? (
            <>
              <p className="flex items-center justify-center gap-2">
                <CheckCircle2 aria-hidden className="size-4 text-emerald-700" />
                {t.routeDone}
              </p>
              <button
                type="button"
                onClick={() => setFilter('draft')}
                className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-600 hover:underline"
              >
                {t.seeDrafts}
              </button>
            </>
          ) : (
            <>
              <p>{format(t.emptyFilter, { q })}</p>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setFilter('all');
                }}
                className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-600 hover:underline"
              >
                {t.resetFilter}
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          id="airport-bulk"
          action={action}
          // Phones: the bulk bar is fixed to the bottom edge; keep the last rows reachable.
          className={selected.size > 0 ? 'max-lg:pb-40' : undefined}
        >
          {hidden}
          {selected.size > 0 && (
            <div
              role="region"
              aria-label={t.selectedRegion}
              className="z-20 flex flex-wrap items-center gap-2 rounded-2xl bg-surface p-3 shadow-lift ring-1 ring-ink-200 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(0.75rem+env(safe-area-inset-bottom))] max-lg:mx-auto max-lg:max-w-xl lg:sticky lg:top-40 lg:mb-3 lg:shadow-soft"
            >
              <p aria-live="polite" className="mr-auto px-1 text-sm font-semibold">
                {format(t.selected, { n: selected.size })}
              </p>
              <button
                type="button"
                onClick={(e) => open('confirm', [...selected], e.currentTarget)}
                className={`${btn} bg-surface text-emerald-800 ring-emerald-200 hover:bg-emerald-50`}
              >
                <Check aria-hidden className="size-4" /> {t.confirmRoute}
              </button>
              <button
                type="button"
                onClick={(e) => open('delete', [...selected], e.currentTarget)}
                className={`${btn} bg-surface text-rose-700 ring-rose-200 hover:bg-rose-50`}
              >
                <Trash2 aria-hidden className="size-4" /> {t.delete}
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className={`${btn} bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50`}
              >
                {t.clear}
              </button>
            </div>
          )}
          <noscript>
            <div className="mb-3 flex gap-2">
              <button name="op" value="confirm" className={`${btn} ring-emerald-200`}>
                {t.confirmRoute}
              </button>
              <button name="op" value="delete" className={`${btn} ring-rose-200`}>
                {t.delete}
              </button>
            </div>
          </noscript>
          <div className="overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-ink-100">
            <table className="w-full text-left text-sm max-md:block">
              <caption className="sr-only">{t.tableCaption}</caption>
              <thead className="border-b border-ink-100 text-xs text-ink-500 max-md:block">
                <tr className="max-md:flex max-md:items-center">
                  <th scope="col" className="w-12 px-3 py-2">
                    <label className="grid size-11 cursor-pointer place-items-center">
                      <span className="sr-only">{t.selectAll}</span>
                      <input
                        type="checkbox"
                        checked={allShownSelected}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? new Set([...selected, ...shownCodes])
                              : new Set([...selected].filter((c) => !shownCodes.includes(c))),
                          )
                        }
                        className="size-4"
                      />
                    </label>
                  </th>
                  <th scope="col" className="w-16 px-2 py-2 max-md:hidden">
                    {t.col.code}
                  </th>
                  <th scope="col" className="px-2 py-2 max-md:hidden">
                    {t.col.airport}
                  </th>
                  <th scope="col" className="px-2 py-2 max-md:hidden">
                    {t.col.country}
                  </th>
                  <th scope="col" className="px-2 py-2 max-md:hidden">
                    {t.col.status}
                  </th>
                  <th scope="col" className="px-2 py-2 max-md:hidden">
                    {t.col.content}
                  </th>
                  <th scope="col" className="px-2 py-2 max-md:hidden">
                    {t.col.actions}
                  </th>
                  <th scope="col" className="px-2 py-2 md:hidden">
                    {t.selectAll}
                  </th>
                </tr>
              </thead>
              <tbody className="max-md:block">
                {shown.map((a) => {
                  const attention = a.routeCheck === 'needed' || !!a.review;
                  return (
                    <tr
                      key={a.code}
                      data-testid="airport-row"
                      data-code={a.code}
                      className={`border-b border-ink-100 last:border-0 hover:bg-ink-50 max-md:relative max-md:block max-md:py-2 max-md:pl-14 ${
                        attention ? 'border-l-[3px] border-l-amber-300' : ''
                      }`}
                    >
                      <td className="px-3 py-2 align-top max-md:absolute max-md:top-2 max-md:left-0">
                        <label className="grid size-11 cursor-pointer place-items-center">
                          <span className="sr-only">{format(t.select, { code: a.code })}</span>
                          <input
                            type="checkbox"
                            name="codes"
                            value={a.code}
                            checked={selected.has(a.code)}
                            onChange={(e) => toggle(a.code, e.target.checked)}
                            className="size-4"
                          />
                        </label>
                      </td>
                      <td className="w-16 px-2 py-3 align-top font-bold tabular-nums max-md:inline max-md:p-0 max-md:pr-2">
                        {a.code}
                      </td>
                      <td className="px-2 py-3 align-top max-md:inline max-md:p-0">
                        <span className="font-medium break-words text-ink-900">{a.name}</span>
                        <span className="block text-xs text-ink-500">{a.city}</span>
                        {a.adminNote && (
                          <span
                            title={a.adminNote}
                            className="mt-0.5 flex max-w-xs items-center gap-1 truncate text-xs text-ink-500"
                          >
                            <StickyNote aria-hidden className="size-3.5 shrink-0" />
                            <span className="truncate">{a.adminNote}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 align-top max-md:block max-md:p-0 max-md:pt-1">
                        {a.countryName}
                      </td>
                      <td className="px-2 py-3 align-top max-md:block max-md:p-0 max-md:pt-1">
                        <span className="flex flex-wrap gap-1.5">
                          <GuideStatusPills
                            t={tg}
                            status={a.status}
                            review={a.review}
                            hasPublished={a.hasPublished}
                            neverVerified={a.neverVerified}
                          />
                          {a.routeCheck === 'needed' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
                              <Route aria-hidden className="size-3.5" />
                              {t.routePill}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-3 align-top text-xs text-ink-500 max-md:block max-md:p-0 max-md:pt-1">
                        {contentState(a)}
                      </td>
                      <td className="px-2 py-2 align-top max-md:block max-md:p-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <Link
                            href={`/${locale}/admin/airports/${a.code}`}
                            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-700 hover:bg-ink-100"
                          >
                            <Pencil aria-hidden className="size-4" /> {t.edit}
                          </Link>
                          {a.routeCheck === 'needed' && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => open('confirm', [a.code], e.currentTarget)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                              >
                                <Check aria-hidden className="size-4" /> {t.confirmRoute}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => open('delete', [a.code], e.currentTarget)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 aria-hidden className="size-4" /> {t.delete}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </form>
      )}

      <dialog
        ref={dialogRef}
        onClose={closeDialog}
        aria-labelledby="airport-dialog-title"
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl p-6 shadow-xl backdrop:bg-scrim"
      >
        {pending && (
          <form action={action} onSubmit={() => setSelected(new Set())}>
            {hidden}
            {pending.codes.map((c) => (
              <input key={c} type="hidden" name="codes" value={c} />
            ))}
            <h2 id="airport-dialog-title" className="text-lg font-bold">
              {pending.op === 'confirm'
                ? format(t.confirmRouteQ, { n: pending.codes.length })
                : format(t.deleteQ, { n: pending.codes.length })}
            </h2>
            <p className="mt-2 text-sm break-words text-ink-700">{listCodes(pending.codes)}</p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDialog}
                className={`${btn} justify-center bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50`}
              >
                {t.cancel}
              </button>
              <button
                name="op"
                value={pending.op}
                className={`${btn} justify-center text-on-fill ${
                  pending.op === 'confirm'
                    ? 'bg-emerald-700 ring-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 ring-rose-700 hover:bg-rose-800'
                }`}
              >
                {pending.op === 'confirm'
                  ? t.confirmRouteYes
                  : format(t.deleteYes, { n: pending.codes.length })}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
