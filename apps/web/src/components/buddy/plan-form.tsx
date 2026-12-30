'use client';

import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { createPlanAction, type PlanFormState } from '@/app/[locale]/buddy/plan-actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

type Option = { code: string; name: string; flag: string };

export function PlanForm({
  locale,
  t,
  countries,
  today,
}: {
  locale: string;
  t: Messages['buddy'];
  countries: Option[];
  today: string;
}) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(createPlanAction, null);
  const e = state?.errors ?? {};
  const msg = (code: string | undefined) =>
    code
      ? (((t.errors as Record<string, unknown>)[code] as string | undefined) ?? t.errors.form)
      : undefined;
  // Date-ordering problems are reported on the field they belong to.
  const formError = e._form ? msg(e._form) : Object.keys(e).length > 0 ? t.errors.form : undefined;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      noValidate
      className="mt-6 space-y-5 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:p-6"
    >
      <input type="hidden" name="locale" value={locale} />
      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          {formError}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.form.destination} error={msg(e.destinationCode)}>
          <select
            name="destination"
            defaultValue=""
            required
            aria-invalid={!!e.destinationCode}
            className={inputCls}
          >
            <option value="" disabled>
              {t.form.select}
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {`${c.flag} ${c.name}`}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t.form.city} hint={t.form.optional} error={msg(e.city)}>
          <input name="city" maxLength={80} autoComplete="off" className={inputCls} />
        </Field>
        <Field label={t.form.start} error={msg(e.startDate)}>
          <input
            name="start"
            type="date"
            min={today}
            required
            aria-invalid={!!e.startDate}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.end} error={msg(e.endDate)}>
          <input
            name="end"
            type="date"
            min={today}
            required
            aria-invalid={!!e.endDate}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.spots} error={msg(e.spots)}>
          <input
            name="spots"
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            defaultValue={1}
            aria-invalid={!!e.spots}
            className={inputCls}
          />
        </Field>
        <Field label={t.form.budget} hint={t.form.optional} error={msg(e.budgetUsd)}>
          <input
            name="budget"
            type="number"
            inputMode="numeric"
            min={10}
            aria-invalid={!!e.budgetUsd}
            className={inputCls}
          />
        </Field>
      </div>
      <Field label={t.form.description} hint={t.form.descriptionHint} error={msg(e.description)}>
        <textarea
          name="description"
          rows={5}
          maxLength={1000}
          required
          aria-invalid={!!e.description}
          className={inputCls}
        />
      </Field>
      <button
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60 sm:w-auto"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {t.form.submit}
      </button>
    </form>
  );
}
