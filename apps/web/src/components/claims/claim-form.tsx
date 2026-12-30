'use client';
import { useActionState } from 'react';
import { Lock } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { startClaimAction } from '@/app/[locale]/compensation/claim/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

export function ClaimForm({
  t,
  locale,
  check,
  feePercent,
}: {
  t: Messages['claim'];
  locale: string;
  feePercent: number;
  check: Record<string, string>;
}) {
  const [state, dispatch, pending] = useActionState(startClaimAction, null);
  const e = state?.errors ?? {};
  const msg = (k: string) =>
    e[k] ? ((t.errors as Record<string, string>)[e[k]] ?? t.errors.generic) : null;
  return (
    <form
      action={dispatch}
      onSubmit={submitKeepingValues(dispatch)}
      className="mt-6 grid gap-4"
      noValidate
    >
      <input type="hidden" name="locale" value={locale} />
      {Object.entries(check).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {msg('_form') && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {msg('_form')}
        </p>
      )}
      <Field id="name" label={t.form.name} error={msg('name')}>
        <input
          id="name"
          name="name"
          autoComplete="name"
          maxLength={100}
          className="input"
          aria-invalid={!!e.name}
          aria-describedby="name-error"
        />
      </Field>
      <Field
        id="bookingRef"
        label={t.form.bookingRef}
        hint={t.form.bookingHint}
        error={msg('bookingRef')}
      >
        <input
          id="bookingRef"
          name="bookingRef"
          maxLength={8}
          autoComplete="off"
          className="input uppercase"
          aria-invalid={!!e.bookingRef}
          aria-describedby="bookingRef-hint bookingRef-error"
        />
      </Field>
      <Field
        id="iban"
        label={t.form.iban}
        hint={format(t.form.ibanHint, { payout: 100 - feePercent })}
        error={msg('iban')}
      >
        <input
          id="iban"
          name="iban"
          maxLength={42}
          autoComplete="off"
          inputMode="text"
          className="input uppercase"
          aria-invalid={!!e.iban}
          aria-describedby="iban-hint iban-error"
        />
      </Field>
      <div>
        <label className="flex items-start gap-2.5 text-sm text-ink-700">
          <input
            type="checkbox"
            name="consent"
            value="1"
            className="mt-0.5 size-4 accent-brand-600"
            aria-invalid={!!e.consent}
            aria-describedby="consent-error"
          />
          {t.form.consent}
        </label>
        {msg('consent') && (
          <p id="consent-error" className="mt-1 text-xs font-medium text-rose-600">
            {msg('consent')}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-600 font-semibold text-on-fill transition hover:bg-brand-700 disabled:opacity-60"
      >
        <Lock className="size-4" aria-hidden /> {t.form.submit}
      </button>
    </form>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink-700">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
