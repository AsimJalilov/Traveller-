'use client';
import { useActionState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { reportSlot, type SlotReportState } from '@/app/[locale]/visa/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

type T = Messages['slots'];

export function SlotReportForm({
  t,
  destination,
  today,
}: {
  t: T;
  destination: string;
  today: string;
}) {
  const [state, action, pending] = useActionState<SlotReportState, FormData>(reportSlot, null);
  const err = (f: string) => {
    const c = state?.errors?.[f];
    return c ? (t.errors[c as keyof T['errors']] ?? t.errors.invalid) : null;
  };
  const input =
    'mt-1 w-full rounded-xl border-0 bg-surface px-3 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none';
  if (state?.ok)
    return (
      <p
        role="status"
        className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200"
      >
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {t.thanks}
      </p>
    );
  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-3 rounded-2xl bg-ink-50 p-4"
      noValidate
    >
      <div>
        <h3 className="text-sm font-semibold">{t.reportTitle}</h3>
        <p className="mt-0.5 text-xs text-ink-500">{t.reportHint}</p>
      </div>
      <input type="hidden" name="destination" value={destination} />
      {err('_form') && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {err('_form')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-ink-700">
          {t.date}
          <input
            type="date"
            name="slotDate"
            min={today}
            required
            className={input}
            aria-invalid={!!err('slotDate')}
          />
          {err('slotDate') && (
            <span className="mt-1 block text-xs text-rose-600">{err('slotDate')}</span>
          )}
        </label>
        <label className="block text-xs font-medium text-ink-700">
          {t.time}
          <input type="time" name="slotTime" className={input} aria-invalid={!!err('slotTime')} />
          {err('slotTime') && (
            <span className="mt-1 block text-xs text-rose-600">{err('slotTime')}</span>
          )}
        </label>
      </div>
      <label className="block text-xs font-medium text-ink-700">
        {t.centre}
        <input name="centre" maxLength={60} className={input} aria-invalid={!!err('centre')} />
        {err('centre') && <span className="mt-1 block text-xs text-rose-600">{err('centre')}</span>}
      </label>
      <button
        disabled={pending}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control bg-tint-soft px-4 text-sm font-semibold text-tint hover:bg-brand-100 disabled:opacity-60"
      >
        <Send className="size-4" aria-hidden /> {t.submit}
      </button>
    </form>
  );
}
