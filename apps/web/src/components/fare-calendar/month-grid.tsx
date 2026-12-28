'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { PartyPopper } from 'lucide-react';
import { BAND_CLS, BandIcon, type BandKey } from './legend';
import type { CalendarCellView } from './types';

const bandKey = (c: CalendarCellView): BandKey =>
  c.fare && c.band ? (c.cheapest ? 'cheapest' : c.band) : 'none';

/**
 * Month grid (`role="grid"`, Monday first). One roving tab stop: arrows move by day / week,
 * Home / End to the row ends, PageUp / PageDown change the month, Enter opens the day.
 */
export function MonthGrid({
  weeks,
  weekdays,
  labelledBy,
  selected,
  onOpen,
  onMonth,
  autoFocus = false,
  onAutoFocused,
}: {
  weeks: CalendarCellView[][];
  weekdays: { short: string; long: string }[];
  labelledBy: string;
  selected: string | null;
  onOpen: (date: string) => void;
  onMonth: (step: -1 | 1) => void;
  /** After PageUp / PageDown loaded a month: focus the tab-stop cell once. */
  autoFocus?: boolean;
  onAutoFocused?: () => void;
}) {
  const days = weeks.flat().filter((c) => c.inMonth);
  const initial =
    selected ??
    days.find((c) => c.cheapest)?.date ??
    days.find((c) => c.fare)?.date ??
    days.find((c) => !c.past)?.date ??
    days[0]?.date ??
    null;
  const [focusDate, setFocusDate] = useState(initial);
  const current = days.some((d) => d.date === focusDate) ? focusDate : initial;
  const refs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!autoFocus || !current) return;
    refs.current.get(current)?.focus();
    onAutoFocused?.();
  }, [autoFocus, current, onAutoFocused]);

  const move = (date: string | undefined) => {
    if (!date) return;
    setFocusDate(date);
    refs.current.get(date)?.focus();
  };

  const onKey = (e: KeyboardEvent, cell: CalendarCellView, row: CalendarCellView[]) => {
    const i = days.findIndex((d) => d.date === cell.date);
    const inRow = row.filter((c) => c.inMonth);
    const step: Record<string, () => void> = {
      ArrowLeft: () => move(days[Math.max(0, i - 1)]?.date),
      ArrowRight: () => move(days[Math.min(days.length - 1, i + 1)]?.date),
      ArrowUp: () => move(days[Math.max(0, i - 7)]?.date ?? days[0]?.date),
      ArrowDown: () => move(days[Math.min(days.length - 1, i + 7)]?.date),
      Home: () => move(inRow[0]?.date),
      End: () => move(inRow[inRow.length - 1]?.date),
      PageUp: () => onMonth(-1),
      PageDown: () => onMonth(1),
    };
    const action = step[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  };

  return (
    <div role="grid" aria-labelledby={labelledBy} className="w-full select-none">
      <div role="row" className="grid grid-cols-7 gap-1">
        {weekdays.map((w) => (
          <div
            key={w.long}
            role="columnheader"
            aria-label={w.long}
            className="py-1 text-center text-xs font-semibold text-ink-500"
          >
            {w.short}
          </div>
        ))}
      </div>
      {weeks.map((row) => (
        <div role="row" key={row[0]?.date} className="mt-1 grid grid-cols-7 gap-1">
          {row.map((c) => {
            if (!c.inMonth) return <div role="gridcell" key={c.date} aria-hidden />;
            const b = bandKey(c);
            const active = !!c.fare;
            return (
              <div role="gridcell" key={c.date} aria-selected={selected === c.date}>
                <button
                  type="button"
                  ref={(el) => {
                    if (el) refs.current.set(c.date, el);
                    else refs.current.delete(c.date);
                  }}
                  data-farecal={c.date}
                  tabIndex={current === c.date ? 0 : -1}
                  aria-label={c.label}
                  aria-disabled={!active || undefined}
                  onFocus={() => setFocusDate(c.date)}
                  onClick={() => active && onOpen(c.date)}
                  onKeyDown={(e) => onKey(e, c, row)}
                  className={`relative flex h-14 w-full min-w-0 flex-col items-start justify-between rounded-lg px-1.5 py-1 text-left ring-1 ring-ink-100 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:h-16 sm:px-2 ${BAND_CLS[b]} ${active ? 'cursor-pointer hover:brightness-95' : 'cursor-default'} ${selected === c.date ? 'outline-2 outline-offset-2 outline-ink-900' : ''} ${c.holiday ? 'ring-2 ring-sun-400' : ''}`}
                >
                  <span className="flex w-full items-center justify-between text-xs leading-none">
                    <span aria-hidden>{c.day}</span>
                    <BandIcon band={b} className="size-3" />
                  </span>
                  {c.holiday && (
                    <span
                      aria-hidden
                      className="flex w-full min-w-0 items-center gap-0.5 text-[10px] leading-none font-semibold"
                    >
                      <PartyPopper className="size-2.5 shrink-0" />
                      <span className="truncate">{c.holiday.short}</span>
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={`text-sm leading-none whitespace-nowrap tabular-nums ${active ? 'font-semibold' : ''}`}
                  >
                    {c.fare ? c.fare.compactText : '—'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Same cell sizes while a month loads. */
export function GridSkeleton() {
  return (
    <div aria-hidden className="w-full">
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-6" />
        ))}
      </div>
      {Array.from({ length: 5 }, (_, r) => (
        <div key={r} className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-ink-100 sm:h-16" />
          ))}
        </div>
      ))}
    </div>
  );
}
