'use client';

import { useActionState } from 'react';
import { Loader2, Send } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import { joinPlanAction, type PlanFormState } from '@/app/[locale]/buddy/plan-actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

export function JoinForm({
  locale,
  planId,
  t,
}: {
  locale: string;
  planId: string;
  t: Messages['buddy'];
}) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(joinPlanAction, null);
  const e = state?.errors ?? {};
  const formCode = e._form;
  const formError = formCode?.startsWith('join.')
    ? t.errors.join[formCode.slice(5) as keyof Messages['buddy']['errors']['join']]
    : formCode
      ? t.errors.join.limit
      : undefined;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      noValidate
      className="mt-4 space-y-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="planId" value={planId} />
      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          {formError}
        </p>
      )}
      <Field
        label={t.detail.message}
        hint={t.detail.messageHint}
        error={e.message ? t.errors.message : undefined}
      >
        <textarea
          name="message"
          rows={4}
          maxLength={500}
          required
          aria-invalid={!!e.message}
          className={inputCls}
        />
      </Field>
      <button
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60 sm:w-auto"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Send className="size-4" aria-hidden />
        )}
        {t.detail.send}
      </button>
    </form>
  );
}
