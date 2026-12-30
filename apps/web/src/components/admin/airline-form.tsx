'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { saveAirlineContact, type ClaimAdminState } from '@/app/[locale]/admin/claims/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field, inputCls } from './ui';

export interface AirlineFormValues {
  isNew: boolean;
  carrier: string;
  name: string;
  claimsEmail: string;
  claimsUrl: string;
  sourceUrl: string;
  lastVerifiedAt: string;
  verifiedBy: string;
}

export function AirlineForm({
  locale,
  t,
  initial,
}: {
  locale: string;
  t: Messages['admin'];
  initial: AirlineFormValues;
}) {
  const [state, action, pending] = useActionState<ClaimAdminState, FormData>(
    saveAirlineContact,
    null,
  );
  const ta = t.claims.airlines;
  const err = (f: string) => {
    const code = state?.errors?.[f];
    if (!code) return undefined;
    return (
      (ta.errors as Record<string, string>)[code] ??
      (t.errors as Record<string, string>)[code] ??
      t.errors.invalid
    );
  };
  const text = (
    name: keyof AirlineFormValues,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string,
  ) => (
    <Field label={label} error={err(name)} hint={hint}>
      <input
        name={name}
        defaultValue={String(initial[name])}
        aria-invalid={!!err(name)}
        className={inputCls}
        {...props}
      />
    </Field>
  );

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      {state?.errors && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {t.errors.form}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
        {initial.isNew ? (
          text('carrier', ta.form.carrier, {
            required: true,
            maxLength: 2,
            autoCapitalize: 'characters',
            className: `${inputCls} uppercase`,
          })
        ) : (
          <Field label={ta.form.carrier}>
            <input type="hidden" name="carrier" value={initial.carrier} />
            <span className={`${inputCls} bg-ink-50 font-mono`}>{initial.carrier}</span>
          </Field>
        )}
        {text('name', ta.form.name, { required: true, maxLength: 80 })}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {text(
          'claimsEmail',
          ta.form.claimsEmail,
          { type: 'email', inputMode: 'email' },
          ta.form.claimsHint,
        )}
        {text('claimsUrl', ta.form.claimsUrl, { type: 'url', placeholder: 'https://' })}
      </div>
      {text(
        'sourceUrl',
        ta.form.sourceUrl,
        { type: 'url', required: true, placeholder: 'https://' },
        t.form.sourceHint,
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        {text('lastVerifiedAt', ta.form.verified, { type: 'date', required: true })}
        {text('verifiedBy', ta.form.verifiedBy, { required: true, maxLength: 120 })}
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-ink-100 pt-5">
        <Link
          href={`/${locale}/admin/airlines`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-ink-700 hover:bg-ink-50 lg:min-h-10"
        >
          {t.form.cancel}
        </Link>
        <button
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t.form.save}
        </button>
      </div>
    </form>
  );
}
