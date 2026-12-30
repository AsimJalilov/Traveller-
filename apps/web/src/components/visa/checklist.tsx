'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Check, PartyPopper, RotateCcw } from 'lucide-react';
import { summarizeProgress } from '@travelapp/core';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import { resetChecklist, setChecklistItem } from '@/app/[locale]/visa/actions';

interface Item {
  id: string;
  label: string;
  description: string | null;
  required: boolean;
}

/** Interactive document checklist. Signed-in users' ticks are saved; guests can tick for the session. */
export function Checklist({
  locale,
  t,
  checklistId,
  items,
  initialChecked,
  signedIn,
  signInHref,
}: {
  locale: Locale;
  t: Messages['visa'];
  checklistId: string;
  items: Item[];
  initialChecked: string[];
  signedIn: boolean;
  signInHref: string;
}) {
  const [checked, setChecked] = useState(() => new Set(initialChecked));
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();
  const p = summarizeProgress(items, checked);
  const left = p.requiredTotal - p.requiredDone;

  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
    setError(false);
    if (!signedIn) return;
    startTransition(async () => {
      const r = await setChecklistItem(id, on).catch(() => ({ ok: false }));
      if (!r.ok) {
        // Roll back just this item.
        setChecked((cur) => {
          const back = new Set(cur);
          if (on) back.delete(id);
          else back.add(id);
          return back;
        });
        setError(true);
      }
    });
  };

  const reset = () => {
    if (!window.confirm(t.confirmReset)) return;
    const before = checked;
    setChecked(new Set());
    if (!signedIn) return;
    startTransition(async () => {
      const r = await resetChecklist(checklistId).catch(() => ({ ok: false }));
      if (!r.ok) {
        setChecked(before);
        setError(true);
      }
    });
  };

  return (
    <div>
      {/* Progress */}
      <div className="rounded-2xl bg-ink-50 p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="font-semibold">{format(t.progress, { done: p.done, total: p.total })}</p>
          <p
            className={`flex items-center gap-1.5 font-medium ${p.ready ? 'text-emerald-700' : 'text-ink-500'}`}
            aria-live="polite"
          >
            {p.ready && <PartyPopper className="size-4" aria-hidden />}
            {p.ready ? t.ready : plural(locale, t.requiredLeft, left)}
          </p>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={p.percent}
          aria-label={format(t.progress, { done: p.done, total: p.total })}
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface ring-1 ring-ink-100"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${p.ready ? 'bg-emerald-500' : 'bg-brand-600'}`}
            style={{ width: `${p.percent}%` }}
          />
        </div>
      </div>

      {!signedIn && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900 ring-1 ring-brand-100">
          {t.signInToSave}
          <Link href={signInHref} className="font-semibold underline underline-offset-2">
            {t.signIn}
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-600">
          {t.saveError}
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {items.map((it) => {
          const on = checked.has(it.id);
          return (
            <li key={it.id}>
              <label
                className={`flex cursor-pointer gap-3.5 rounded-2xl p-4 ring-1 transition ${
                  on
                    ? 'bg-emerald-50/70 ring-emerald-200'
                    : 'bg-surface ring-ink-100 hover:ring-ink-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => toggle(it.id, e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg ring-2 transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 ${
                    on ? 'bg-emerald-500 text-on-fill ring-emerald-500' : 'bg-surface ring-ink-200'
                  }`}
                >
                  {on && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block font-medium ${on ? 'text-ink-500 line-through decoration-ink-300' : ''}`}
                  >
                    {it.label}
                  </span>
                  {it.description && (
                    <span className="mt-1 block text-sm text-ink-500">{it.description}</span>
                  )}
                </span>
                {!it.required && (
                  <span className="h-fit shrink-0 rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-500">
                    {t.optional}
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>

      {p.done > 0 && (
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-ink-500 hover:bg-ink-50 hover:text-ink-900"
        >
          <RotateCcw className="size-4" aria-hidden /> {t.reset}
        </button>
      )}
    </div>
  );
}
