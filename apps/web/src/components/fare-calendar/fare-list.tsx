'use client';

import { useState } from 'react';
import { ChevronRight, PartyPopper } from 'lucide-react';
import { BAND_CLS, BandIcon, type BandKey } from './legend';
import type { CalendarCellView, CalendarLabels } from './types';

type Sort = 'price' | 'date';

/**
 * List fallback ("Siyahı"): priced days only. Phone = rows that open the day; desktop =
 * a table with a caption and price / date sort (`aria-sort`).
 */
export function FareList({
  days,
  labels,
  caption,
  onOpen,
}: {
  days: CalendarCellView[];
  labels: CalendarLabels;
  caption: string;
  onOpen: (date: string) => void;
}) {
  const [sort, setSort] = useState<Sort>('price');
  const priced = days.filter((d) => d.fare);
  const rows = [...priced].sort((a, b) =>
    sort === 'price'
      ? (a.fare?.cents ?? 0) - (b.fare?.cents ?? 0) || a.date.localeCompare(b.date)
      : a.date.localeCompare(b.date),
  );
  if (rows.length === 0)
    return (
      <p className="rounded-2xl border border-dashed border-ink-200 p-6 text-sm text-ink-500">
        {labels.listEmpty}
      </p>
    );

  const band = (c: CalendarCellView): BandKey => (c.cheapest ? 'cheapest' : (c.band ?? 'none'));
  const badge = (c: CalendarCellView) => (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${BAND_CLS[band(c)]}`}
    >
      <BandIcon band={band(c)} className="size-3" />
      {c.bandText}
    </span>
  );
  const holidayTag = (c: CalendarCellView) =>
    c.holiday ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-ink-900 ring-2 ring-sun-400">
        <PartyPopper aria-hidden className="size-3" />
        {c.holiday.name}
      </span>
    ) : null;
  const sortButton = (s: Sort, text: string) => (
    <button
      type="button"
      onClick={() => setSort(s)}
      aria-pressed={sort === s}
      className={`min-h-11 rounded-full px-3 text-sm font-semibold ring-1 ring-ink-200 ${sort === s ? 'bg-ink-900 text-on-fill ring-ink-900' : 'bg-surface text-ink-700 hover:bg-ink-50'}`}
    >
      {text}
    </button>
  );

  return (
    <div>
      <div role="group" aria-label={labels.sortBy} className="mb-3 flex flex-wrap gap-2">
        {sortButton('price', labels.sortPrice)}
        {sortButton('date', labels.sortDate)}
      </div>

      <ul className="divide-y divide-ink-100 rounded-2xl bg-surface ring-1 ring-ink-100 lg:hidden">
        {rows.map((c) => (
          <li key={c.date}>
            <button
              type="button"
              onClick={() => onOpen(c.date)}
              data-farecal={c.date}
              aria-label={c.label}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-ink-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{c.fare?.rangeText}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {badge(c)}
                  {holidayTag(c)}
                </span>
              </span>
              <span className="font-bold whitespace-nowrap tabular-nums">{c.fare?.priceText}</span>
              <ChevronRight aria-hidden className="size-4 text-ink-500" />
            </button>
          </li>
        ))}
      </ul>

      <table className="hidden w-full text-left text-sm lg:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-ink-500">
          <tr>
            <th
              scope="col"
              aria-sort={sort === 'date' ? 'ascending' : undefined}
              className="py-2 pr-4 font-medium"
            >
              {labels.colDepart}
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              {labels.colReturn}
            </th>
            <th
              scope="col"
              aria-sort={sort === 'price' ? 'ascending' : undefined}
              className="py-2 pr-4 text-right font-medium"
            >
              {labels.colPrice}
            </th>
            <th scope="col" className="py-2 font-medium">
              {labels.colBand}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((c) => (
            <tr key={c.date}>
              <td className="py-2 pr-4">
                <button
                  type="button"
                  onClick={() => onOpen(c.date)}
                  data-farecal={c.date}
                  aria-label={c.label}
                  className="min-h-11 font-semibold text-brand-700 hover:underline"
                >
                  {c.fare?.departText}
                </button>
              </td>
              <td className="py-2 pr-4 whitespace-nowrap">{c.fare?.returnText}</td>
              <td className="py-2 pr-4 text-right font-bold whitespace-nowrap tabular-nums">
                {c.fare?.priceText}
              </td>
              <td className="py-2">
                <span className="flex flex-wrap gap-1">
                  {badge(c)}
                  {holidayTag(c)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
