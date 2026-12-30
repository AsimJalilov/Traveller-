'use client';

import { useActionState } from 'react';
import { Flag, Loader2 } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { reportAction, type ReportFormState } from '@/app/[locale]/buddy/moderation-actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

const REASONS = ['harassment', 'scam', 'fake_profile', 'inappropriate', 'safety', 'other'] as const;

export function ReportForm({
  locale,
  t,
  userId,
  planId,
}: {
  locale: string;
  t: Messages['buddy'];
  userId: string;
  planId: string;
}) {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(reportAction, null);
  const e = state?.errors ?? {};
  const formCode = e._form;
  const formError =
    formCode === 'join.notFound'
      ? t.errors.join.notFound
      : formCode
        ? ((t.errors as Record<string, unknown>)[formCode] as string | undefined)
        : undefined;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      noValidate
      className="mt-6 space-y-5 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:p-6"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="planId" value={planId} />
      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          {formError}
        </p>
      )}
      <fieldset aria-describedby={e.reason ? 'reason-error' : undefined}>
        <legend className="text-sm font-medium text-ink-700">{t.report.reason}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {REASONS.map((r) => (
            <label
              key={r}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-brand-500"
            >
              <input type="radio" name="reason" value={r} className="accent-brand-600" />
              {t.report.reasons[r]}
            </label>
          ))}
        </div>
        {e.reason && (
          <p id="reason-error" className="mt-1 text-xs text-rose-600">
            {t.errors.reason}
          </p>
        )}
      </fieldset>
      <Field
        label={t.report.details}
        hint={t.report.detailsHint}
        error={e.details ? t.errors.details : undefined}
      >
        <textarea
          name="details"
          rows={4}
          maxLength={1000}
          aria-invalid={!!e.details}
          className={inputCls}
        />
      </Field>
      <label className="flex items-start gap-3 rounded-xl bg-ink-50 p-3 text-sm">
        <input type="checkbox" name="block" className="mt-0.5 accent-brand-600" />
        <span>
          <span className="font-medium">{t.report.block}</span>
          <span className="block text-ink-500">{t.report.blockHint}</span>
        </span>
      </label>
      <button
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-3 font-semibold text-on-fill hover:bg-rose-800 disabled:opacity-60 sm:w-auto"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Flag className="size-4" aria-hidden />
        )}
        {t.report.submit}
      </button>
    </form>
  );
}
