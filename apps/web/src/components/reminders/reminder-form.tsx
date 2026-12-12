'use client';

import { useActionState, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { REMINDER_TIMEZONES } from '@travelapp/core';
import type { Messages } from '@travelapp/i18n';
import { createReminderAction, type ReminderFormState } from '@/app/[locale]/reminders/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const WEEKDAYS = [1, 2, 3, 4, 5];

const inputCls =
  'mt-1.5 block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none aria-[invalid=true]:ring-rose-400';

export function ReminderForm({
  locale,
  t,
  channelNames,
  destinations,
  defaultDestination,
  dayNames,
  reachable,
  profileHref,
  connectLabel,
}: {
  locale: string;
  t: Messages['reminders'];
  channelNames: Record<'telegram' | 'push' | 'email', string>;
  destinations: { code: string; name: string; flag: string }[];
  defaultDestination: string;
  /** Short weekday names indexed 0 = Sunday … 6 = Saturday. */
  dayNames: string[];
  reachable: Record<'telegram' | 'push' | 'email', boolean>;
  profileHref: string;
  connectLabel: string;
}) {
  const [state, action, pending] = useActionState<ReminderFormState, FormData>(
    createReminderAction,
    null,
  );
  const [days, setDays] = useState<number[]>([1]);
  // Default to the browser's time zone when we offer it (set on the DOM once, after hydration).
  const pickLocalZone = (el: HTMLSelectElement | null) => {
    if (!el || el.dataset.init) return;
    el.dataset.init = '1';
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if ((REMINDER_TIMEZONES as readonly string[]).includes(local)) el.value = local;
  };
  const err = (f: string) => {
    const c = state?.errors?.[f];
    return c ? (t.errors[c as keyof typeof t.errors] ?? t.errors.invalid) : undefined;
  };
  const toggle = (d: number) =>
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const anyChannel = reachable.telegram || reachable.push || reachable.email;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-5 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      {(state?.errors?._form || (state?.errors && Object.keys(state.errors).length > 0)) && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {state?.errors?._form
            ? (t.errors[state.errors._form as keyof typeof t.errors] ?? t.errors.form)
            : t.errors.form}
        </p>
      )}

      <label className="block text-sm font-medium text-ink-700">
        {t.destination}
        <select
          name="destination"
          required
          defaultValue={defaultDestination}
          aria-invalid={!!err('destinationCode')}
          className={inputCls}
        >
          {destinations.map((d) => (
            <option key={d.code} value={d.code}>
              {d.flag} {d.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.days}</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DAY_ORDER.map((d) => {
            const on = days.includes(d);
            return (
              <label
                key={d}
                className={`grid h-10 min-w-12 cursor-pointer place-items-center rounded-xl px-3 text-sm font-semibold ring-1 transition has-focus-visible:outline-2 has-focus-visible:outline-brand-500 ${
                  on
                    ? 'bg-brand-600 text-white ring-brand-600'
                    : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50'
                }`}
              >
                <input
                  type="checkbox"
                  name="days"
                  value={d}
                  checked={on}
                  onChange={() => toggle(d)}
                  className="sr-only"
                />
                {dayNames[d]}
              </label>
            );
          })}
        </div>
        <div className="mt-2 flex gap-3 text-sm">
          <button
            type="button"
            onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}
            className="font-medium text-brand-600 hover:underline"
          >
            {t.everyDay}
          </button>
          <button
            type="button"
            onClick={() => setDays(WEEKDAYS)}
            className="font-medium text-brand-600 hover:underline"
          >
            {t.weekdays}
          </button>
        </div>
        {err('daysOfWeek') && <p className="mt-1 text-xs text-rose-600">{err('daysOfWeek')}</p>}
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm font-medium text-ink-700">
          {t.time}
          <input
            name="time"
            type="time"
            required
            defaultValue="09:00"
            aria-invalid={!!err('timeOfDay')}
            className={inputCls}
          />
        </label>
        <label className="block text-sm font-medium text-ink-700">
          {t.timezone}
          <select name="timezone" defaultValue="Asia/Baku" ref={pickLocalZone} className={inputCls}>
            {REMINDER_TIMEZONES.map((z) => (
              <option key={z} value={z}>
                {z.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.channels}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(['telegram', 'push', 'email'] as const).map((c) => (
            <label
              key={c}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ring-1 ring-ink-200 ${reachable[c] ? 'cursor-pointer bg-white' : 'bg-ink-50 text-ink-400'}`}
            >
              <input
                type="checkbox"
                name="channels"
                value={c}
                defaultChecked={reachable[c]}
                disabled={!reachable[c]}
                className="size-4 accent-brand-600"
              />
              {channelNames[c]}
            </label>
          ))}
        </div>
        {!anyChannel || !reachable.telegram || !reachable.push ? (
          <a
            href={profileHref}
            className="mt-2 inline-block text-xs font-semibold text-brand-600 hover:underline"
          >
            {connectLabel}
          </a>
        ) : null}
        {err('channels') && <p className="mt-1 text-xs text-rose-600">{err('channels')}</p>}
      </fieldset>

      <p className="rounded-xl bg-ink-50 p-3 text-xs text-ink-500">{t.honest}</p>

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {t.create}
      </button>
    </form>
  );
}
