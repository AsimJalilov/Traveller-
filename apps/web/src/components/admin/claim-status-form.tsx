'use client';

import { useActionState, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { updateClaimStatus, type ClaimAdminState } from '@/app/[locale]/admin/claims/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field, inputCls } from './ui';

export function ClaimStatusForm({
  locale,
  id,
  from,
  options,
  currency,
  feePercent,
  airlineRef,
  t,
  statusLabels,
}: {
  locale: string;
  id: string;
  from: string;
  options: readonly string[];
  currency: string;
  feePercent: number;
  airlineRef: string;
  t: Messages['admin']['claims']['update'];
  statusLabels: Messages['claim']['status'];
}) {
  const [state, action, pending] = useActionState<ClaimAdminState, FormData>(
    updateClaimStatus,
    null,
  );
  const [to, setTo] = useState(options[0] ?? '');
  const label = (s: string) => (statusLabels as Record<string, string>)[s] ?? s;
  const statusErr = state?.errors?.status;
  const statusMsg = statusErr === 'conflict' ? t.conflict : statusErr ? t.invalid : undefined;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
    >
      <h2 className="font-semibold">{t.title}</h2>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="from" value={from} />
      {statusMsg && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {statusMsg}
        </p>
      )}
      <Field label={t.to}>
        <select
          name="status"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className={inputCls}
        >
          {options.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
      </Field>
      {to === 'paid' && (
        <Field
          label={format(t.received, { currency })}
          hint={format(t.receivedHint, { fee: feePercent, payout: 100 - feePercent })}
          error={state?.errors?.received ? t.amount : undefined}
        >
          <input
            name="received"
            inputMode="decimal"
            required
            placeholder="400.00"
            aria-invalid={!!state?.errors?.received}
            className={inputCls}
          />
        </Field>
      )}
      {to !== 'paid' && <input type="hidden" name="received" value="" />}
      <Field label={t.airlineRef}>
        <input name="airlineRef" defaultValue={airlineRef} maxLength={60} className={inputCls} />
      </Field>
      <Field label={t.note}>
        <textarea name="note" rows={3} maxLength={500} className={inputCls} />
      </Field>
      <button
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {t.submit}
      </button>
    </form>
  );
}
