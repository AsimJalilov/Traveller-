'use client';

import { useActionState } from 'react';
import type { Messages } from '@travelapp/i18n';
import { resolveReportAction, type ReportAdminState } from '@/app/[locale]/admin/reports/actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

export function ReportResolveForm({
  locale,
  id,
  hasPlan,
  t,
}: {
  locale: string;
  id: string;
  hasPlan: boolean;
  t: Messages['admin']['reports'];
}) {
  const [state, action, pending] = useActionState<ReportAdminState, FormData>(
    resolveReportAction,
    null,
  );
  const e = state?.errors ?? {};
  const formError = e._form ? t.errors[e._form as keyof typeof t.errors] : undefined;
  const actions = hasPlan
    ? (['dismiss', 'hide_plan', 'suspend'] as const)
    : (['dismiss', 'suspend'] as const);

  return (
    <form action={action} onSubmit={submitKeepingValues(action)} noValidate className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="hasPlan" value={hasPlan ? '1' : '0'} />
      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          {formError}
        </p>
      )}
      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.resolve.action}</legend>
        <div className="mt-2 space-y-2">
          {actions.map((a) => (
            <label
              key={a}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-brand-500"
            >
              <input type="radio" name="action" value={a} className="accent-brand-600" />
              {t.resolve.actions[a]}
            </label>
          ))}
        </div>
        {e.action && (
          <p className="mt-1 text-xs text-rose-600">
            {t.errors[e.action as 'action' | 'noPlan'] ?? t.errors.action}
          </p>
        )}
      </fieldset>
      <Field
        label={t.resolve.note}
        hint={t.resolve.noteHint}
        error={e.note ? t.errors.note : undefined}
      >
        <textarea
          name="note"
          rows={3}
          maxLength={500}
          aria-invalid={!!e.note}
          className={inputCls}
        />
      </Field>
      <button
        disabled={pending}
        className="rounded-xl bg-ink-900 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-ink-700 disabled:opacity-60"
      >
        {t.resolve.submit}
      </button>
    </form>
  );
}
