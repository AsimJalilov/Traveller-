'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { BellPlus, ExternalLink, Luggage, PartyPopper, X } from 'lucide-react';
import type { CalendarCellView, CalendarLabels } from './types';

/** Day content: dates, nights, price "from", airline line and the three actions. */
export function DayDetails({
  cell,
  labels,
  nightsText,
  tripLimit,
  headingId,
}: {
  cell: CalendarCellView;
  labels: CalendarLabels;
  nightsText: string;
  /** Shown instead of "Add to My trips" when the plan limit is reached. */
  tripLimit: ReactNode | null;
  headingId: string;
}) {
  const f = cell.fare;
  if (!f) return null;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 id={headingId} className="text-lg font-bold text-balance">
          {f.rangeText}
        </h2>
        <p className="text-sm text-ink-500">{nightsText}</p>
      </div>
      {cell.holiday && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-surface px-3 py-2 text-sm ring-2 ring-sun-400">
          <PartyPopper aria-hidden className="size-4 shrink-0" />
          <span className="font-semibold">{cell.holiday.line}</span>
          <Link
            href={cell.holiday.href}
            className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
          >
            {labels.holidayLink}
          </Link>
        </p>
      )}
      <p className="text-3xl font-extrabold tracking-tight whitespace-nowrap">{f.fromText}</p>
      <p className="text-sm text-ink-700">{f.detailText}</p>
      <div className="flex flex-col gap-2">
        <Link
          href={f.alertHref}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <BellPlus aria-hidden className="size-4" />
          {labels.createAlert}
        </Link>
        {tripLimit ?? (
          <Link
            href={f.tripHref}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <Luggage aria-hidden className="size-4" />
            {labels.addTrip}
          </Link>
        )}
        <a
          href={f.flightHref}
          target="_blank"
          rel="sponsored nofollow noopener"
          title={labels.sponsored}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          {labels.searchFlight}
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only"> {labels.opensPartner}</span>
        </a>
      </div>
    </div>
  );
}

/**
 * Phone bottom sheet: a modal `<dialog>` (focus stays inside, Esc closes); on close the focus
 * goes back to the day that opened it.
 */
export function DaySheet({
  open,
  onClose,
  returnFocus,
  labels,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  returnFocus: () => void;
  labels: CalendarLabels;
  children: ReactNode;
  labelledBy: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onClose={() => {
        onClose();
        returnFocus();
      }}
      onClick={(e) => {
        // A click on the backdrop (the dialog box itself, outside the panel) closes it.
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-3xl bg-surface p-0 shadow-lift backdrop:bg-scrim"
    >
      <div className="relative px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-full text-ink-500 hover:bg-ink-50"
          aria-label={labels.close}
        >
          <X aria-hidden className="size-5" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
