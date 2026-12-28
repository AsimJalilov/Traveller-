'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Bell, Check, Loader2 } from 'lucide-react';
import { saveHolidayReminders } from '@/app/[locale]/holidays/actions';

export interface ReminderToggleLabels {
  remindSwitch: string;
  remindHint: string;
  remindKinds: string;
  remindAll: string;
  remindSaved: string;
  remindError: string;
  remindNoChannel: string;
  remindChannelsLink: string;
  kinds: { id: string; label: string }[];
}

/**
 * "Bayramdan əvvəl xatırlat": switch + kind checkboxes, saved on change. On failure the
 * control goes back to the last saved state with an inline error.
 */
export function HolidayReminderToggle({
  labels: l,
  initial,
  noChannel,
  channelsHref,
  idPrefix = 'holiday-remind',
}: {
  labels: ReminderToggleLabels;
  initial: { enabled: boolean; kinds: string[] };
  noChannel: boolean;
  channelsHref: string;
  idPrefix?: string;
}) {
  const [savedState, setSavedState] = useState(initial);
  const [state, setState] = useState(initial);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [pending, startTransition] = useTransition();

  const save = (next: { enabled: boolean; kinds: string[] }) => {
    setState(next);
    setStatus('idle');
    startTransition(async () => {
      const r = await saveHolidayReminders(next).catch(() => null);
      if (!r) {
        setState(savedState);
        setStatus('error');
        return;
      }
      setSavedState(r);
      setState(r);
      setStatus('saved');
    });
  };

  const all = state.kinds.length === 0;
  const toggleKind = (id: string) => {
    const kinds = state.kinds.includes(id)
      ? state.kinds.filter((k) => k !== id)
      : [...state.kinds, id];
    save({ ...state, kinds });
  };
  const chip = (on: boolean) =>
    `inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600 ${
      on
        ? 'bg-brand-600 text-white ring-brand-600'
        : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50'
    }`;

  return (
    <div className="rounded-[var(--radius-card)] bg-white p-4 shadow-soft ring-1 ring-ink-100 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Bell aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-switch`} className="font-semibold">
              {l.remindSwitch}
            </label>
            <p id={`${idPrefix}-hint`} className="text-sm text-ink-500">
              {l.remindHint}
            </p>
          </div>
        </div>
        <button
          id={`${idPrefix}-switch`}
          type="button"
          role="switch"
          aria-checked={state.enabled}
          aria-describedby={`${idPrefix}-hint`}
          disabled={pending}
          onClick={() => save({ ...state, enabled: !state.enabled })}
          className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-full p-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-70 ${
            state.enabled ? 'bg-brand-600' : 'bg-ink-200'
          }`}
        >
          <span
            aria-hidden
            className={`inline-flex size-9 items-center justify-center rounded-full bg-white shadow transition ${
              state.enabled ? 'translate-x-5' : ''
            }`}
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin text-ink-500" />
            ) : (
              state.enabled && <Check className="size-4 text-brand-600" />
            )}
          </span>
        </button>
      </div>

      {state.enabled && (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-ink-700">{l.remindKinds}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <label className={chip(all)}>
              <input
                type="checkbox"
                className="sr-only"
                checked={all}
                disabled={pending}
                onChange={() => !all && save({ ...state, kinds: [] })}
              />
              {all && <Check aria-hidden className="size-4" />}
              {l.remindAll}
            </label>
            {l.kinds.map((k) => {
              const on = state.kinds.includes(k.id);
              return (
                <label key={k.id} className={chip(on)}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    disabled={pending}
                    onChange={() => toggleKind(k.id)}
                  />
                  {on && <Check aria-hidden className="size-4" />}
                  {k.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {state.enabled && noChannel && (
        <p className="mt-3 text-sm text-amber-800">
          {l.remindNoChannel}{' '}
          <Link href={channelsHref} className="font-semibold underline">
            {l.remindChannelsLink}
          </Link>
        </p>
      )}
      <p aria-live="polite" className="mt-2 text-sm empty:mt-0">
        {status === 'saved' && <span className="text-emerald-700">{l.remindSaved}</span>}
        {status === 'error' && <span className="text-rose-700">{l.remindError}</span>}
      </p>
    </div>
  );
}
