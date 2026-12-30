'use client';

import { Minus, Plus } from 'lucide-react';
import { useId } from 'react';

/** Number input as − value + (44 px buttons); faster on phones than a long select. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  decreaseLabel,
  increaseLabel,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  const id = useId();
  const btn =
    'grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-brand-700 ring-1 ring-ink-200 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-ink-400 disabled:hover:bg-surface';
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="block text-sm font-semibold text-ink-700">
        {label}
      </span>
      <div className="mt-1.5 flex items-center gap-2 rounded-2xl bg-ink-50 p-1 ring-1 ring-ink-100">
        <button
          type="button"
          className={btn}
          aria-label={decreaseLabel}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          <Minus aria-hidden className="size-4" />
        </button>
        <output
          aria-live="polite"
          aria-labelledby={`${id}-label`}
          className="flex-1 text-center text-lg font-bold tabular-nums"
        >
          {value}
        </output>
        <button
          type="button"
          className={btn}
          aria-label={increaseLabel}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
