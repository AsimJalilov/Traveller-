'use client';

import { useRef, type KeyboardEvent } from 'react';

/**
 * Segmented control for 2–4 exclusive views (HIG segmented-controls) with radio-group
 * semantics: one tab stop, arrow keys move and select, Home/End jump.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: {
  /** Accessible name of the group. */
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const move = (next: number) => {
    const i = (next + options.length) % options.length;
    const option = options[i];
    if (!option) return;
    onChange(option.value);
    refs.current[i]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    };
    if (e.key in step) move(index + (step[e.key] ?? 0));
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(options.length - 1);
    else return;
    e.preventDefault();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`inline-flex rounded-control bg-ink-100 p-0.5 ${className}`.trim()}
    >
      {options.map((o, i) => {
        const on = i === index;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`min-h-11 flex-1 rounded-[0.5rem] px-4 text-subhead font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-tint ${
              on ? 'bg-surface text-label shadow-sm' : 'text-secondary-label hover:text-label'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
