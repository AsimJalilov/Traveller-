'use client';

import { useActionState } from 'react';
import { Loader2 } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { phoneAction, type PhoneState } from '@/app/[locale]/buddy/actions';
import { inputCls } from '@/components/admin/ui';

export function PhoneForm({
  locale,
  t,
  next,
}: {
  locale: string;
  t: Messages['buddy'];
  /** Where to go back after the phone is verified (discount codes). */
  next?: string | null;
}) {
  const [state, action, pending] = useActionState<PhoneState, FormData>(phoneAction, null);
  const step = state?.step ?? 'phone';
  const error = state?.error
    ? ((t.errors as Record<string, unknown>)[state.error] as string | undefined)
    : undefined;
  const errId = 'phone-error';

  return (
    <form action={action} className="mt-4 space-y-3" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {step === 'phone' ? (
        <>
          <label className="block text-sm font-medium text-ink-700" htmlFor="phone">
            {t.phone.label}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+994 50 123 45 67"
              defaultValue={state?.phone ?? ''}
              aria-invalid={!!error}
              aria-describedby={error ? errId : undefined}
              className={`${inputCls} mt-0 sm:flex-1`}
            />
            <button
              name="intent"
              value="send"
              disabled={pending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t.phone.send}
            </button>
          </div>
        </>
      ) : (
        <>
          <input type="hidden" name="phone" value={state?.phone ?? ''} />
          <p className="text-sm text-ink-700" role="status">
            {format(t.phone.sent, { phone: state?.phone ?? '' })}
          </p>
          <label className="block text-sm font-medium text-ink-700" htmlFor="code">
            {t.phone.codeLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              aria-invalid={!!error}
              aria-describedby={error ? errId : undefined}
              className={`${inputCls} mt-0 font-mono tracking-[0.3em] sm:w-40`}
            />
            <button
              name="intent"
              value="check"
              disabled={pending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t.phone.confirm}
            </button>
            <button
              name="intent"
              value="send"
              disabled={pending}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-100"
            >
              {t.phone.send}
            </button>
          </div>
        </>
      )}
      {error && (
        <p id={errId} className="text-sm text-rose-600">
          {error}
        </p>
      )}
    </form>
  );
}
