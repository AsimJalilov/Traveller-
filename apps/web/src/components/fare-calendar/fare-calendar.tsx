'use client';

import {
  useCallback,
  useId,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { RetryButton } from '@/components/retry-button';
import { DayDetails, DaySheet } from './day-sheet';
import { FareList } from './fare-list';
import { Legend } from './legend';
import { GridSkeleton, MonthGrid } from './month-grid';
import type { CalendarCellView, CalendarLabels } from './types';
import { AirportField } from '@/components/airport-field';

type View = 'grid' | 'list';
const VIEW_KEY = 'travelapp:fare-calendar:view';

const viewListeners = new Set<() => void>();
const readView = (): View => {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
};

/** Grid / list choice, remembered in localStorage (grid for everyone by default). */
function useStoredView(): [View, (v: View) => void] {
  const view = useSyncExternalStore(
    (cb) => {
      viewListeners.add(cb);
      window.addEventListener('storage', cb);
      return () => {
        viewListeners.delete(cb);
        window.removeEventListener('storage', cb);
      };
    },
    readView,
    () => 'grid' as View,
  );
  const set = (v: View) => {
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
    viewListeners.forEach((l) => l());
  };
  return [view, set];
}

const DESKTOP = '(min-width: 1024px)';
function useDesktop() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

export type CalendarStatus =
  | { kind: 'ok'; weeks: CalendarCellView[][]; empty: boolean }
  | { kind: 'message'; text: string; retry: string | null };

export interface CalendarNav {
  monthLabel: string;
  prevHref: string | null;
  nextHref: string | null;
  nights: number;
  nightsOptions: { n: number; label: string; href: string }[];
  origin: string;
  originError: string | null;
  /** Calendar URL without `from`; the origin field adds it. */
  originBase: string;
}

/**
 * Cheap-date calendar (client part): controls, month bar, grid or list, legend and the day
 * sheet (bottom sheet on phones, sticky side panel on desktop). Month and nights changes
 * load the server page again; the old grid gives way to a skeleton meanwhile.
 */
export function FareCalendar({
  labels,
  nav,
  status,
  weekdays,
  currencyNote,
  nightsText,
  tripLimit,
  listCaption,
}: {
  labels: CalendarLabels;
  nav: CalendarNav;
  status: CalendarStatus;
  weekdays: { short: string; long: string }[];
  currencyNote: string;
  nightsText: string;
  tripLimit: ReactNode | null;
  listCaption: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [view, setView] = useStoredView();
  const [selected, setSelected] = useState<string | null>(null);
  const [origin, setOrigin] = useState(nav.origin);
  const [refocusGrid, setRefocusGrid] = useState(false);
  const desktop = useDesktop();
  const ids = useId();
  const monthId = `${ids}-month`;
  const sheetHeading = `${ids}-sheet`;

  const clearRefocus = useCallback(() => setRefocusGrid(false), []);
  const go = (href: string | null) => {
    if (!href) return;
    setSelected(null);
    startTransition(() => router.push(href, { scroll: false }));
  };
  const pickView = setView;

  const weeks = status.kind === 'ok' ? status.weeks : [];
  const days = weeks.flat().filter((c) => c.inMonth);
  const cell = days.find((c) => c.date === selected && c.fare) ?? null;
  const returnFocus = () => {
    const date = selected;
    if (!date) return;
    requestAnimationFrame(() =>
      [...document.querySelectorAll<HTMLElement>(`[data-farecal="${date}"]`)]
        .find((el) => el.offsetParent !== null)
        ?.focus(),
    );
  };

  const details = cell ? (
    <DayDetails
      cell={cell}
      labels={labels}
      nightsText={nightsText}
      tripLimit={tripLimit}
      headingId={sheetHeading}
    />
  ) : null;

  const segBtn = (v: View, text: string, icon: ReactNode) => (
    <button
      type="button"
      role="radio"
      aria-checked={view === v}
      tabIndex={view === v ? 0 : -1}
      onClick={() => pickView(v)}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault();
          const next = v === 'grid' ? 'list' : 'grid';
          pickView(next);
          (
            e.currentTarget.parentElement?.querySelector(
              `[data-view="${next}"]`,
            ) as HTMLElement | null
          )?.focus();
        }
      }}
      data-view={v}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${view === v ? 'bg-surface text-ink-900 shadow-soft' : 'text-ink-500 hover:text-ink-900'}`}
    >
      {icon}
      {text}
    </button>
  );

  return (
    <div className="mt-6">
      {/* Summary line first ("GYD · 7 gecə — Dəyiş"); origin and nights open under it. */}
      <details
        open={!!nav.originError}
        className="group/disclosure overflow-hidden rounded-group bg-surface ring-1 ring-separator"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2.5 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-body text-label">
              {nav.origin} · {nightsText}
            </span>
            <span className="block text-footnote text-secondary-label">{currencyNote}</span>
          </span>
          <span className="shrink-0 text-body font-semibold text-tint">{labels.change}</span>
          <ChevronDown
            aria-hidden
            className="size-5 shrink-0 text-ink-500 transition-transform group-open/disclosure:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-4 border-t border-separator p-4 sm:p-5">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const code = origin.trim().toUpperCase();
              go(`${nav.originBase}&${new URLSearchParams({ from: code })}`);
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${ids}-origin`} className="text-sm font-medium text-ink-700">
                {labels.origin}
              </label>
              <div className="w-64 max-w-full">
                <AirportField
                  id={`${ids}-origin`}
                  name="from"
                  defaultCode={origin}
                  onCodeChange={(c) => setOrigin(c.toUpperCase())}
                  ariaInvalid={!!nav.originError}
                  ariaDescribedBy={nav.originError ? `${ids}-origin-error` : undefined}
                  inputClassName="input font-semibold"
                />
              </div>
            </div>
            <button type="submit" className={buttonClass({ variant: 'tinted' })}>
              {labels.originApply}
            </button>
            {nav.originError && (
              <p
                id={`${ids}-origin-error`}
                role="alert"
                className="w-full text-sm font-medium text-rose-600"
              >
                {nav.originError}
              </p>
            )}
          </form>

          <div role="group" aria-labelledby={`${ids}-nights`}>
            <p id={`${ids}-nights`} className="text-sm font-medium text-ink-700">
              {labels.nightsLabel}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {nav.nightsOptions.map((o) => (
                <button
                  key={o.n}
                  type="button"
                  aria-pressed={o.n === nav.nights}
                  onClick={() => o.n !== nav.nights && go(o.href)}
                  className={`inline-flex min-h-11 items-center rounded-pill px-4 text-subhead font-semibold ring-1 transition ${o.n === nav.nights ? 'bg-tint-soft text-brand-700 ring-brand-200' : 'bg-surface text-ink-700 ring-ink-200 hover:ring-ink-400'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)]">
        <section aria-labelledby={monthId} className="min-w-0">
          {/* Month bar + view toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => go(nav.prevHref)}
                disabled={!nav.prevHref}
                aria-label={labels.prevMonth}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-ink-200 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft aria-hidden className="size-5" />
              </button>
              <h2
                id={monthId}
                aria-live="polite"
                className="min-w-0 px-2 text-center text-lg font-bold first-letter:uppercase"
              >
                {nav.monthLabel}
              </h2>
              <button
                type="button"
                onClick={() => go(nav.nextHref)}
                disabled={!nav.nextHref}
                aria-label={labels.nextMonth}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-ink-200 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight aria-hidden className="size-5" />
              </button>
            </div>
            <div
              role="radiogroup"
              aria-label={labels.view}
              className="inline-flex gap-1 rounded-xl bg-ink-100 p-1"
            >
              {segBtn('grid', labels.viewGrid, <CalendarDays aria-hidden className="size-4" />)}
              {segBtn('list', labels.viewList, <List aria-hidden className="size-4" />)}
            </div>
          </div>

          <div className="mt-4" aria-busy={pending}>
            {status.kind === 'message' ? (
              <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-5 ring-1 ring-ink-100">
                <p role="alert" className="text-ink-700">
                  {status.text}
                </p>
                {status.retry && <RetryButton label={status.retry} />}
              </div>
            ) : pending ? (
              <GridSkeleton />
            ) : view === 'grid' ? (
              <MonthGrid
                weeks={weeks}
                weekdays={weekdays}
                labelledBy={monthId}
                selected={selected}
                onOpen={setSelected}
                onMonth={(step) => {
                  const target = step < 0 ? nav.prevHref : nav.nextHref;
                  if (!target) return;
                  setRefocusGrid(true);
                  go(target);
                }}
                autoFocus={refocusGrid}
                onAutoFocused={clearRefocus}
              />
            ) : (
              <FareList days={days} labels={labels} caption={listCaption} onOpen={setSelected} />
            )}
          </div>

          {status.kind === 'ok' && status.empty && !pending && (
            <div className="mt-4 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-ink-200 p-5">
              <p className="text-sm text-ink-700">{labels.empty}</p>
              {nav.nextHref && (
                <button
                  type="button"
                  onClick={() => go(nav.nextHref)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100"
                >
                  {labels.nextMonth}
                  <ChevronRight aria-hidden className="size-4" />
                </button>
              )}
            </div>
          )}

          {status.kind === 'ok' && (
            <Legend
              labels={labels}
              holidays={status.weeks.some((w) => w.some((c) => !!c.holiday))}
            />
          )}
        </section>

        {/* Desktop: sticky side panel */}
        {desktop && status.kind === 'ok' && (
          <aside
            aria-labelledby={cell ? sheetHeading : undefined}
            aria-label={cell ? undefined : labels.pickDay}
            className="h-fit rounded-group bg-surface p-5 ring-1 ring-separator lg:sticky lg:top-24"
          >
            {details ?? <p className="text-sm text-ink-500">{labels.pickDay}</p>}
          </aside>
        )}
      </div>

      {!desktop && (
        <DaySheet
          open={!!cell}
          onClose={() => setSelected(null)}
          returnFocus={returnFocus}
          labels={labels}
          labelledBy={sheetHeading}
        >
          {details}
        </DaySheet>
      )}
    </div>
  );
}
