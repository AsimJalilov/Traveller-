'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Loader2 } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, format, type Messages } from '@travelapp/i18n';
import { saveCountryGuide, type AdminFormState } from '@/app/[locale]/admin/actions';
import { Field, inputCls } from './ui';

export interface GuideFormValues {
  isNew: boolean;
  countryCode: string;
  currency: string;
  avgDailyBudget: string;
  safety: string;
  language: string;
  plugType: string;
  tips: Record<'az' | 'en' | 'ru' | 'tr', string>;
  sourceUrl: string;
  lastVerifiedAt: string;
  verifiedBy: string;
}

const TIP_FIELD = { az: 'tipsAz', en: 'tipsEn', ru: 'tipsRu', tr: 'tipsTr' } as const;

export function GuideForm({
  locale,
  t,
  countries,
  initial,
}: {
  locale: string;
  t: Messages['admin'];
  countries: { code: string; name: string; flag: string }[];
  initial: GuideFormValues;
}) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveCountryGuide, null);
  const err = (f: string) => {
    const code = state?.errors?.[f];
    return code ? (t.errors[code as keyof typeof t.errors] ?? t.errors.invalid) : undefined;
  };

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="isNew" value={initial.isNew ? '1' : '0'} />
      {!initial.isNew && <input type="hidden" name="countryCode" value={initial.countryCode} />}
      {state?.errors && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {t.errors.form}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label={t.form.country} error={err('countryCode')} className="sm:col-span-2">
          <select
            name={initial.isNew ? 'countryCode' : undefined}
            disabled={!initial.isNew}
            required
            defaultValue={initial.countryCode}
            aria-invalid={!!err('countryCode')}
            className={`${inputCls} disabled:bg-ink-50`}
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
        <Field label={t.form.currency} error={err('currency')}>
          <input
            name="currency"
            required
            maxLength={3}
            defaultValue={initial.currency}
            aria-invalid={!!err('currency')}
            className={`${inputCls} uppercase`}
          />
        </Field>
        <Field label={t.form.avgDailyBudget} error={err('avgDailyBudget')}>
          <input
            name="avgDailyBudget"
            type="number"
            min={1}
            required
            defaultValue={initial.avgDailyBudget}
            aria-invalid={!!err('avgDailyBudget')}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.safety} error={err('safety')}>
          <input
            name="safety"
            type="number"
            min={1}
            max={5}
            required
            defaultValue={initial.safety}
            aria-invalid={!!err('safety')}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.plugType} hint={t.form.plugHint} error={err('plugType')}>
          <input
            name="plugType"
            required
            defaultValue={initial.plugType}
            aria-invalid={!!err('plugType')}
            className={`${inputCls} uppercase`}
          />
        </Field>
        <Field label={t.form.language} error={err('language')} className="sm:col-span-3">
          <input
            name="language"
            required
            defaultValue={initial.language}
            aria-invalid={!!err('language')}
            className={inputCls}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {LOCALES.map((l) => (
          <Field
            key={l}
            label={format(t.form.tips, { language: LOCALE_LABELS[l] })}
            hint={t.form.tipsHint}
          >
            <textarea
              name={TIP_FIELD[l]}
              rows={4}
              lang={l}
              defaultValue={initial.tips[l]}
              className={inputCls}
            />
          </Field>
        ))}
      </div>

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
          href={`/${locale}/admin/guides`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-ink-500 hover:bg-ink-50 lg:min-h-10"
        >
          {t.form.cancel}
        </Link>
      </div>
    </form>
  );
}
