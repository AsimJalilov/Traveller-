'use client';

import { Check } from 'lucide-react';
import { THIRD_COUNTRY_VISAS, TRANSIT_RESIDENCE_CODES } from '@travelapp/core';

import type { HeldLabels, HeldValue } from './held-labels';

export type { HeldLabels, HeldValue } from './held-labels';

function Chip({
  on,
  label,
  onClick,
  testid,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  testid?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      data-testid={testid}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 ring-inset transition ${
        on
          ? 'bg-tint/12 text-tint ring-tint/40'
          : 'bg-surface text-label ring-separator hover:bg-ink-50'
      }`}
    >
      {on ? <Check aria-hidden className="size-4" /> : null}
      {label}
    </button>
  );
}

/** Held-visa chips (multi-select, `aria-pressed`) + "Heç biri". Country codes only. */
export function HeldVisaChips({
  value,
  onChange,
  labels,
  idPrefix,
}: {
  value: HeldValue;
  onChange: (v: HeldValue) => void;
  labels: HeldLabels;
  idPrefix: string;
}) {
  const toggle = (key: 'visas' | 'residence', code: string) => {
    const list = value[key].includes(code)
      ? value[key].filter((c) => c !== code)
      : [...value[key], code];
    onChange({ ...value, [key]: list, none: false });
  };
  const group = (key: 'visas' | 'residence', codes: readonly string[], title: string) => (
    <fieldset className="space-y-2">
      <legend id={`${idPrefix}-${key}`} className="text-sm font-semibold text-label">
        {title}
      </legend>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${idPrefix}-${key}`}>
        {codes.map((c) => (
          <Chip
            key={c}
            on={value[key].includes(c)}
            label={labels.names[c] ?? c}
            onClick={() => toggle(key, c)}
            testid={`held-${key}-${c}`}
          />
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-3">
      {group('visas', THIRD_COUNTRY_VISAS, labels.visas)}
      {group('residence', TRANSIT_RESIDENCE_CODES, labels.residence)}
      <Chip
        on={value.none}
        label={labels.none}
        onClick={() => onChange({ visas: [], residence: [], none: !value.none })}
        testid="held-none"
      />
    </div>
  );
}
