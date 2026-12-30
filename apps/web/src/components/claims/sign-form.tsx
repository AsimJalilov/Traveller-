'use client';
import { useActionState } from 'react';
import { PenLine } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { signClaimAction } from '@/app/[locale]/compensation/claim/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field } from './claim-form';

export function SignForm({ t, locale, id }: { t: Messages['claim']; locale: string; id: string }) {
  const [state, dispatch, pending] = useActionState(signClaimAction, null);
  const e = state?.errors ?? {};
  const msg = (k: string) =>
    e[k] ? ((t.errors as Record<string, string>)[e[k]] ?? t.errors.generic) : null;
  return (
    <form
      action={dispatch}
      onSubmit={submitKeepingValues(dispatch)}
      className="mt-4 grid gap-4"
      noValidate
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      {msg('_form') && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {msg('_form')}
        </p>
      )}
      <Field id="signName" label={t.detail.signName} error={msg('signName')}>
        <input
          id="signName"
          name="signName"
          autoComplete="name"
          maxLength={100}
          className="input font-serif text-lg italic"
          aria-invalid={!!e.signName}
          aria-describedby="signName-error"
        />
      </Field>
      <div>
        <label className="flex items-start gap-2.5 text-sm text-ink-700">
          <input
            type="checkbox"
            name="signConsent"
            value="1"
            className="mt-0.5 size-4 accent-brand-600"
            aria-describedby="signConsent-error"
          />
          {t.detail.signConsent}
        </label>
        {msg('signConsent') && (
          <p id="signConsent-error" className="mt-1 text-xs font-medium text-rose-600">
            {msg('signConsent')}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-700 font-semibold text-on-fill transition hover:bg-emerald-800 disabled:opacity-60"
      >
        <PenLine className="size-4" aria-hidden /> {t.detail.sign}
      </button>
    </form>
  );
}
