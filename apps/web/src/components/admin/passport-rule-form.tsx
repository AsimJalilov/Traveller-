'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Info, Loader2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import {
  savePassportRule,
  type PassportRuleAdminState,
} from '@/app/[locale]/admin/passport-rules/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field, inputCls } from './ui';

export interface PassportRuleFormValues {
  id: string | null;
  isDraft: boolean;
  passportCountryCode: string;
  destinationCode: string;
  basis: 'arrival' | 'departure';
  extraMonths: string;
  blankPages: string;
  idCardAccepted: boolean;
  reviewNote: string;
  sourceUrl: string;
  lastVerifiedAt: string;
  verifiedBy: string;
}

export function PassportRuleForm({
  locale,
  t,
  countries,
  passports,
  initial,
}: {
  locale: string;
  t: Messages['admin'];
  countries: { code: string; name: string; flag: string }[];
  passports: { code: string; name: string; flag: string }[];
  initial: PassportRuleFormValues;
}) {
  const [state, action, pending] = useActionState<PassportRuleAdminState, FormData>(
    savePassportRule,
    null,
  );
  const tp = t.passportRules;
  const err = (f: string) => {
    const code = state?.errors?.[f];
    if (!code) return undefined;
    return (
      (tp.errors as Record<string, string>)[code] ??
      (t.errors as Record<string, string>)[code] ??
      t.errors.invalid
    );
  };
  const countrySelect = (
    name: 'passportCountryCode' | 'destinationCode',
    list: { code: string; name: string; flag: string }[],
  ) => (
    <select
      name={name}
      required
      defaultValue={initial[name]}
      aria-invalid={!!err(name)}
      className={inputCls}
    >
      <option value="" disabled>
        {t.form.select}
      </option>
      {list.map((c) => (
        <option key={c.code} value={c.code}>
          {c.flag} {c.name}
        </option>
      ))}
    </select>
  );

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {state?.errors && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {t.errors.form}
        </p>
      )}
      {initial.isDraft && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {tp.form.draftHint}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={tp.form.passport} error={err('passportCountryCode')}>
          {countrySelect('passportCountryCode', passports)}
        </Field>
        <Field label={tp.form.destination} error={err('destinationCode')}>
          {countrySelect('destinationCode', countries)}
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{tp.form.basis}</legend>
        <div className="mt-2 flex flex-wrap gap-x-6">
          {(['arrival', 'departure'] as const).map((b) => (
            <label key={b} className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
              <input
                type="radio"
                name="basis"
                value={b}
                defaultChecked={initial.basis === b}
                className="size-5 border-ink-200 text-brand-600"
              />
              {tp.basis[b]}
            </label>
          ))}
        </div>
        {err('basis') && <p className="mt-1 text-xs text-rose-600">{err('basis')}</p>}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label={tp.form.extraMonths}
          hint={tp.form.extraMonthsHint}
          error={err('extraMonths')}
        >
          <input
            name="extraMonths"
            type="number"
            min={0}
            max={12}
            required
            defaultValue={initial.extraMonths}
            aria-invalid={!!err('extraMonths')}
            className={inputCls}
          />
        </Field>
        <Field label={tp.form.blankPages} hint={tp.form.blankPagesHint} error={err('blankPages')}>
          <input
            name="blankPages"
            type="number"
            min={0}
            max={4}
            defaultValue={initial.blankPages}
            aria-invalid={!!err('blankPages')}
            className={inputCls}
          />
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink-700">
        <input
          type="checkbox"
          name="idCardAccepted"
          defaultChecked={initial.idCardAccepted}
          className="size-5 rounded border-ink-200 text-brand-600"
        />
        {tp.form.idCardAccepted}
      </label>

      <Field label={tp.form.reviewNote} hint={tp.form.reviewNoteHint} error={err('reviewNote')}>
        <textarea
          name="reviewNote"
          rows={2}
          maxLength={500}
          defaultValue={initial.reviewNote}
          className={inputCls}
        />
      </Field>

      <Field label={tp.form.sourceUrl} error={err('sourceUrl')} hint={t.form.sourceHint}>
        <input
          name="sourceUrl"
          type="url"
          required
          placeholder="https://"
          defaultValue={initial.sourceUrl}
          aria-invalid={!!err('sourceUrl')}
          className={inputCls}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={tp.form.verified} error={err('lastVerifiedAt')}>
          <input
            name="lastVerifiedAt"
            type="date"
            required
            defaultValue={initial.lastVerifiedAt}
            aria-invalid={!!err('lastVerifiedAt')}
            className={inputCls}
          />
        </Field>
        <Field label={tp.form.verifiedBy} error={err('verifiedBy')}>
          <input
            name="verifiedBy"
            required
            maxLength={120}
            defaultValue={initial.verifiedBy}
            aria-invalid={!!err('verifiedBy')}
            className={inputCls}
          />
        </Field>
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-ink-100 pt-5">
        <Link
          href={`/${locale}/admin/passport-rules`}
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
