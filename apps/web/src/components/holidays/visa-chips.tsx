'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, FileWarning, Globe, ShieldCheck } from 'lucide-react';

// Vizasız uses ShieldCheck so it never looks like the selected chip's check mark.
const ICONS = { free: ShieldCheck, easy: Globe, required: FileWarning } as const;

export interface VisaChip {
  id: 'all' | 'free' | 'easy' | 'required';
  label: string;
  /** Live-region text after the cards swap ("6 səfər göstərilir"). */
  announce: string;
}

/**
 * Visa filter for holiday deals: one choice (ARIA radiogroup, arrow keys), every chip's cards
 * are already rendered from the same cached result, so switching never calls a provider.
 * `?visa=` follows the choice when `syncUrl` is on (shareable, back button works).
 */
export function HolidayVisaChips({
  label,
  chips,
  panels,
  initial,
  syncUrl = false,
  idPrefix,
  empty,
}: {
  label: string;
  chips: VisaChip[];
  /** null = no trips in this chip: the empty line + "Hamısını göstər". */
  panels: (ReactNode | null)[];
  empty: { text: string; showAll: string };
  initial: VisaChip['id'];
  syncUrl?: boolean;
  idPrefix: string;
}) {
  const start = Math.max(
    0,
    chips.findIndex((c) => c.id === initial),
  );
  const [selected, setSelected] = useState(start);
  const [live, setLive] = useState('');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!syncUrl) return;
    const onPop = () => {
      const v = new URL(window.location.href).searchParams.get('visa') ?? 'all';
      const i = chips.findIndex((c) => c.id === v);
      setSelected(i < 0 ? 0 : i);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [chips, syncUrl]);

  const choose = (i: number, focus = false) => {
    const chip = chips[i];
    if (!chip) return;
    setSelected(i);
    setLive(chip.announce);
    if (focus) refs.current[i]?.focus();
    if (syncUrl) {
      const url = new URL(window.location.href);
      if (chip.id === 'all') url.searchParams.delete('visa');
      else url.searchParams.set('visa', chip.id);
      window.history.pushState(null, '', url);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const keys: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowDown: i + 1,
      ArrowLeft: i - 1,
      ArrowUp: i - 1,
      Home: 0,
      End: chips.length - 1,
    };
    const to = keys[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose((to + chips.length) % chips.length, true);
  };

  return (
    <div>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {chips.map((c, i) => {
          const on = i === selected;
          const Icon = c.id === 'all' ? null : ICONS[c.id];
          return (
            <button
              key={c.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:outline-none ${
                on
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'
              }`}
            >
              {on ? (
                <Check aria-hidden className="size-4" />
              ) : (
                Icon && <Icon aria-hidden className="size-4" />
              )}
              {c.label}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="sr-only">
        {live}
      </p>
      {panels.map((p, i) => (
        <div key={chips[i]?.id ?? i} id={`${idPrefix}-${chips[i]?.id}`} hidden={i !== selected}>
          {p ?? (
            <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border-2 border-dashed border-ink-100 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-ink-500">{empty.text}</p>
              <button
                type="button"
                onClick={() => choose(0, true)}
                className="inline-flex min-h-11 items-center rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                {empty.showAll}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
