'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Info, Loader2 } from 'lucide-react';
import { VISA_TYPES, type VisaType } from '@travelapp/core';
import { LOCALES, type Locale, type Messages } from '@travelapp/i18n';
import {
  saveInsuranceRequirement,
  type InsuranceAdminState,
} from '@/app/[locale]/admin/insurance/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field, inputCls } from './ui';

export interface InsuranceRequirementFormValues {
  isNew: boolean;
  isDraft: boolean;
  destinationCode: string;
  required: boolean;
  minMedicalCover: string;
  coverCurrency: string;
  appliesTo: VisaType[];
  text: Record<Locale, string>;
  sourceUrl: string;
  lastVerifiedAt: string;
  verifiedBy: string;
}

const textField = { az: 'textAz', en: 'textEn', ru: 'textRu', tr: 'textTr' } as const;

export function InsuranceRequirementForm({
  locale,
  t,
  visaTypes,
  countries,
  initial,
}: {
  locale: string;
  t: Messages['admin'];
  visaTypes: Messages['visaType'];
  countries: { code: string; name: string; flag: string }[];
  initial: InsuranceRequirementFormValues;
}) {
  const [state, action, pending] = useActionState<InsuranceAdminState, FormData>(
    saveInsuranceRequirement,
    null,
  );
  const ti = t.insurance;
  const err = (f: string) => {
    const code = state?.errors?.[f];
    if (!code) return undefined;
    return (
      (ti.errors as Record<string, string>)[code] ??
      (t.errors as Record<string, string>)[code] ??
      t.errors.invalid
    );
  };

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
      {initial.isDraft && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {ti.form.draftHint}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label={ti.form.destination} error={err('destinationCode')} className="sm:col-span-3">
          {initial.isNew ? (
            <select
              name="destinationCode"
              required
              defaultValue={initial.destinationCode}
              aria-invalid={!!err('destinationCode')}
              className={inputCls}
            >
              <option value="" disabled>
                {t.form.select}
              </option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input type="hidden" name="destinationCode" value={initial.destinationCode} />
              <span className={`${inputCls} bg-ink-50`}>
                {countries.find((c) => c.code === initial.destinationCode)?.name ??
                  initial.destinationCode}
              </span>
            </>
          )}
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink-700 sm:col-span-3">
          <input
            type="checkbox"
            name="required"
            defaultChecked={initial.required}
            className="size-5 rounded border-ink-200 text-brand-600"
          />
          {ti.form.required}
        </label>
        <Field
          label={ti.form.minMedicalCover}
          error={err('minMedicalCover')}
          className="sm:col-span-2"
        >
          <input
            name="minMedicalCover"
            required
            inputMode="numeric"
            pattern="\d*"
            defaultValue={initial.minMedicalCover}
            aria-invalid={!!err('minMedicalCover')}
            className={inputCls}
          />
        </Field>
        <Field label={ti.form.coverCurrency} error={err('coverCurrency') ?? err('currency')}>
          <input
            name="coverCurrency"
            required
            maxLength={3}
            defaultValue={initial.coverCurrency}
            aria-invalid={!!err('coverCurrency')}
            className={`${inputCls} uppercase`}
          />
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{ti.form.appliesTo}</legend>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {VISA_TYPES.map((v) => (
            <label key={v} className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                name="appliesTo"
                value={v}
                defaultChecked={initial.appliesTo.includes(v)}
                className="size-5 rounded border-ink-200 text-brand-600"
              />
              {visaTypes[v]}
            </label>
          ))}
        </div>
        {err('appliesTo') && <p className="mt-1 text-xs text-rose-600">{err('appliesTo')}</p>}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        {LOCALES.map((l) => (
          <Field
            key={l}
            label={ti.form[textField[l]]}
            hint={ti.form.textHint}
            error={err(textField[l])}
          >
            <textarea
              name={textField[l]}
              rows={2}
              maxLength={400}
              defaultValue={initial.text[l]}
              className={inputCls}
            />
          </Field>
        ))}
      </div>

      <Field label={ti.form.sourceUrl} error={err('sourceUrl')} hint={t.form.sourceHint}>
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
        <Field label={ti.form.verified} error={err('lastVerifiedAt')}>
          <input
            name="lastVerifiedAt"
            type="date"
            required
            defaultValue={initial.lastVerifiedAt}
            aria-invalid={!!err('lastVerifiedAt')}
            className={inputCls}
          />
        </Field>
        <Field label={ti.form.verifiedBy} error={err('verifiedBy')}>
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
          href={`/${locale}/admin/insurance`}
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
