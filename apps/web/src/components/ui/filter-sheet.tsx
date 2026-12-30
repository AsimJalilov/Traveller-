'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { buttonClass } from './button';
import { Sheet } from './sheet';

/**
 * "Filtrlər" button next to a search field that opens the filters in a sheet (HIG sheets); the
 * badge shows how many filters are on. The filters themselves stay ordinary links and forms.
 */
export function FilterSheet({
  label,
  count,
  closeLabel,
  className = '',
  children,
}: {
  label: string;
  /** Active filters (0 hides the badge). */
  count: number;
  closeLabel: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`${buttonClass({ variant: 'tinted' })} ${className}`.trim()}
      >
        <SlidersHorizontal aria-hidden className="size-4" />
        {label}
        {count > 0 ? (
          <span className="grid min-w-5 place-items-center rounded-pill bg-tint px-1.5 text-caption text-on-fill tabular-nums">
            {count}
          </span>
        ) : null}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} closeLabel={closeLabel}>
        {/* A tap on a filter link navigates; close so the sheet is not left open on Back. */}
        <div
          className="space-y-5"
          onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}
        >
          {children}
        </div>
      </Sheet>
    </>
  );
}
