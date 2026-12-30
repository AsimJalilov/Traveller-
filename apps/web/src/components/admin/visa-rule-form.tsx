'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Loader2 } from 'lucide-react';
import {
  SUPPORTED_PASSPORTS,
  THIRD_COUNTRY_VISAS,
  VISA_TYPES,
  type ThirdCountryVisa,
  type VisaType,
} from '@travelapp/core';
import type { Messages } from '@travelapp/i18n';
import { saveVisaRule, type AdminFormState } from '@/app/[locale]/admin/actions';
import { Field, inputCls } from './ui';

export interface VisaRuleFormValues {
  id?: string;
  passportCountryCode: string;
  destinationCode: string;
  type: VisaType;
  maxStayDays: string;
  /** Typical processing days (visa-required lead time); empty = the generic buffer. */
  typicalProcessingDays: string;
  notes: string;
  evisaUrl: string;
  sourceUrl: string;
  lastVerifiedAt: string;
  verifiedBy: string;
  altVisas: ThirdCountryVisa[];
  altMaxStayDays: string;
  altConditionsAz: string;
  altConditionsEn: string;
  altConditionsRu: string;
  altConditionsTr: string;
}

export function VisaRuleForm({
  locale,
  t,
  visaTypes,
  visaNames,
  countries,
  initial,
  processing,
}: {
  locale: string;
  t: Messages['admin'];
  /** "Adi baxılma müddəti (gün)" label + hint (holidays.admin). */
  processing: { label: string; hint: string };
  visaTypes: Messages['visaType'];
  visaNames: Messages['visaList']['visaNames'];
  countries: { code: string; name: string; flag: string }[];
  initial: VisaRuleFormValues;
}) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveVisaRule, null);
  const err = (f: string) => {
    const code = state?.errors?.[f];
    return code ? (t.errors[code as keyof typeof t.errors] ?? t.errors.invalid) : undefined;
  };
  const passportOptions = countries.filter((c) =>
    (SUPPORTED_PASSPORTS as readonly string[]).includes(c.code),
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

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.form.passport} error={err('passportCountryCode')}>
          <select
            name="passportCountryCode"
            defaultValue={initial.passportCountryCode}
            aria-invalid={!!err('passportCountryCode')}
            className={inputCls}
          >
            {passportOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.form.destination} error={err('destinationCode')}>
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
        </Field>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.form.type}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {VISA_TYPES.map((v) => (
            <label
              key={v}
              className="cursor-pointer rounded-xl px-3.5 py-2 text-sm font-medium ring-1 ring-ink-200 transition hover:ring-ink-400 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700 has-[:checked]:ring-2 has-[:checked]:ring-brand-500"
            >
              <input
                type="radio"
                name="type"
                value={v}
                defaultChecked={initial.type === v}
                className="sr-only"
              />
              {visaTypes[v]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.form.maxStayDays} hint={t.form.maxStayHint} error={err('maxStayDays')}>
          <input
            name="maxStayDays"
            type="number"
            min={1}
            max={3650}
            inputMode="numeric"
            defaultValue={initial.maxStayDays}
            aria-invalid={!!err('maxStayDays')}
            className={inputCls}
          />
        </Field>
        <Field label={processing.label} hint={processing.hint} error={err('typicalProcessingDays')}>
          <input
            name="typicalProcessingDays"
            type="number"
            min={1}
            max={180}
            inputMode="numeric"
            defaultValue={initial.typicalProcessingDays}
            aria-invalid={!!err('typicalProcessingDays')}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.evisaUrl} error={err('evisaUrl')}>
          <input
            name="evisaUrl"
            type="url"
            placeholder="https://"
            defaultValue={initial.evisaUrl}
            aria-invalid={!!err('evisaUrl')}
            className={inputCls}
          />
        </Field>
      </div>

      <Field label={t.form.notes} error={err('notes')}>
        <textarea name="notes" rows={3} defaultValue={initial.notes} className={inputCls} />
      </Field>

      <fieldset className="rounded-xl p-4 ring-1 ring-ink-100">
        <legend className="px-1 text-sm font-semibold text-ink-900">{t.form.altTitle}</legend>
        <p className="text-sm text-ink-500">{t.form.altHint}</p>
        <div className="mt-3 flex flex-wrap gap-2" aria-invalid={!!err('altVisas')}>
          {THIRD_COUNTRY_VISAS.map((v) => (
            <label
              key={v}
              className="cursor-pointer rounded-xl px-3 py-1.5 text-sm font-medium ring-1 ring-ink-200 transition hover:ring-ink-400 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700 has-[:checked]:ring-2 has-[:checked]:ring-brand-500"
            >
              <input
                type="checkbox"
                name="altVisas"
                value={v}
                defaultChecked={initial.altVisas.includes(v)}
                className="sr-only"
              />
              {visaNames[v]}
            </label>
          ))}
        </div>
        {err('altVisas') && (
          <p className="mt-2 text-sm text-rose-700" role="alert">
            {err('altVisas')}
          </p>
        )}
        <div className="mt-4 max-w-xs">
          <Field label={t.form.altMaxStayDays} error={err('altMaxStayDays')}>
            <input
              name="altMaxStayDays"
              type="number"
              min={1}
              max={3650}
              inputMode="numeric"
              defaultValue={initial.altMaxStayDays}
              aria-invalid={!!err('altMaxStayDays')}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(
            [
              ['altConditionsAz', 'AZ'],
              ['altConditionsEn', 'EN'],
              ['altConditionsRu', 'RU'],
              ['altConditionsTr', 'TR'],
            ] as const
          ).map(([name, lang]) => (
            <Field key={name} label={`${t.form.altConditions} (${lang})`} error={err(name)}>
              <textarea
                name={name}
                rows={3}
                maxLength={1000}
                defaultValue={initial[name]}
                className={inputCls}
              />
            </Field>
          ))}
        </div>
      </fieldset>

      <div className="rounded-xl bg-ink-50 p-4 ring-1 ring-ink-100">
        <Field label={t.form.sourceUrl} hint={t.form.sourceHint} error={err('sourceUrl')}>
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
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field label={t.form.lastVerifiedAt} error={err('lastVerifiedAt')}>
            <input
              name="lastVerifiedAt"
              type="date"
              required
              defaultValue={initial.lastVerifiedAt}
              aria-invalid={!!err('lastVerifiedAt')}
              className={inputCls}
            />
          </Field>
          <Field label={t.form.verifiedBy} error={err('verifiedBy')}>
            <input
              name="verifiedBy"
              required
              defaultValue={initial.verifiedBy}
              aria-invalid={!!err('verifiedBy')}
              className={inputCls}
            />
          </Field>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t.form.save}
        </button>
        <Link
          href={`/${locale}/admin/visa-rules`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-ink-500 hover:bg-ink-50 lg:min-h-10"
        >
          {t.form.cancel}
        </Link>
      </div>
    </form>
  );
}
