'use client';

import { useActionState, useState } from 'react';
import { Star } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { rateAction, type RatingFormState } from '@/app/[locale]/buddy/chat-actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

export function RatingForm({
  locale,
  planId,
  rateeId,
  name,
  t,
  starLabels,
}: {
  locale: string;
  planId: string;
  rateeId: string;
  name: string;
  t: Messages['buddy'];
  /** "1 star" … "5 stars", already pluralized on the server. */
  starLabels: string[];
}) {
  const [state, action, pending] = useActionState<RatingFormState, FormData>(rateAction, null);
  const [stars, setStars] = useState(0);
  const e = state?.errors ?? {};
  const formCode = e._form;
  const formError = formCode?.startsWith('rating.')
    ? t.errors.rating[formCode.slice(7) as keyof Messages['buddy']['errors']['rating']]
    : undefined;

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      noValidate
      className="space-y-3 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="planId" value={planId} />
      <input type="hidden" name="rateeId" value={rateeId} />
      <p className="font-semibold">{format(t.rating.about, { name })}</p>
      {formError && (
        <p role="alert" className="text-sm text-rose-700">
          {formError}
        </p>
      )}
      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.rating.stars}</legend>
        <div className="mt-1 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="cursor-pointer rounded-lg p-1 focus-within:ring-2 focus-within:ring-brand-500"
            >
              <input
                type="radio"
                name="stars"
                value={n}
                className="sr-only"
                onChange={() => setStars(n)}
              />
              <Star
                className={`size-8 ${n <= stars ? 'fill-amber-400 text-amber-500' : 'text-ink-400'}`}
                aria-hidden
              />
              <span className="sr-only">{starLabels[n - 1]}</span>
            </label>
          ))}
        </div>
        {e.stars && <p className="mt-1 text-xs text-rose-600">{t.errors.stars}</p>}
      </fieldset>
      <Field
        label={t.rating.comment}
        hint={t.rating.commentHint}
        error={e.comment ? t.errors.comment : undefined}
      >
        <textarea name="comment" rows={3} maxLength={500} className={inputCls} />
      </Field>
      <button
        disabled={pending}
        className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
      >
        {t.rating.submit}
      </button>
    </form>
  );
}

export function RatingBadge({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-700">
      <Star className="size-3.5 fill-amber-400 text-amber-500" aria-hidden />
      {text}
    </span>
  );
}
