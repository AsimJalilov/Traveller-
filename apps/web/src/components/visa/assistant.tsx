'use client';
import { useActionState, useRef } from 'react';
import Link from 'next/link';
import { ExternalLink, Info, Loader2, Sparkles } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { askAssistant, type AssistantState } from '@/app/[locale]/visa/assistant-action';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

export function VisaAssistantCard({
  locale,
  t,
  destination,
  signedIn,
  signInHref,
  dailyLimit,
}: {
  locale: string;
  t: Messages['assistant'];
  destination: string;
  signedIn: boolean;
  signInHref: string;
  dailyLimit: number;
}) {
  const [state, action, pending] = useActionState<AssistantState, FormData>(askAssistant, null);
  const input = useRef<HTMLTextAreaElement>(null);
  const error = state && 'error' in state ? state.error : null;
  const answer = state && 'status' in state ? state : null;
  const sourceLabel = {
    checklist: t.checklistSource,
    visa: t.visaSource,
    guide: t.guideSource,
    appointment: t.officialSite,
  };

  return (
    <section
      id="assistant"
      aria-labelledby="assistant-title"
      className="scroll-mt-24 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <h2 id="assistant-title" className="flex items-center gap-2 text-lg font-bold">
        <Sparkles className="size-5 text-brand-600" aria-hidden /> {t.title}
      </h2>
      <p className="mt-1.5 text-sm text-ink-500">{t.subtitle}</p>

      {!signedIn ? (
        <Link
          href={signInHref}
          className="mt-5 flex w-full items-center justify-center rounded-xl bg-ink-50 px-4 py-3 text-sm font-semibold text-ink-700 hover:bg-ink-100"
        >
          {t.signIn}
        </Link>
      ) : (
        <>
          <div aria-live="polite" className="mt-5 space-y-3 empty:hidden">
            {answer && (
              <>
                <div className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm text-white">
                    <span className="sr-only">{t.you}: </span>
                    {answer.question}
                  </p>
                </div>
                <div className="flex gap-2.5">
                  <span
                    className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"
                    aria-hidden
                  >
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-ink-50 px-4 py-3 text-sm">
                    {answer.demo && (
                      <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-200">
                        {t.demo}
                      </p>
                    )}
                    <p className="leading-relaxed whitespace-pre-line text-ink-900">
                      {answer.status === 'answered' ? answer.answer : t.unknown}
                    </p>
                    {answer.sources.length > 0 && (
                      <div className="mt-3 border-t border-ink-100 pt-2.5">
                        <p className="text-xs font-semibold text-ink-500">{t.sources}</p>
                        <ul className="mt-1 space-y-1">
                          {answer.sources.map((s) => (
                            <li key={s.url}>
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                              >
                                {sourceLabel[s.kind]}{' '}
                                <ExternalLink className="size-3" aria-hidden />
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200"
              >
                {t.errors[error]}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {t.examples.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  if (input.current) {
                    input.current.value = e;
                    input.current.focus();
                  }
                }}
                className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
              >
                {e}
              </button>
            ))}
          </div>

          <form action={action} onSubmit={submitKeepingValues(action)} className="mt-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="destination" value={destination} />
            <label htmlFor="assistant-q" className="sr-only">
              {t.title}
            </label>
            <textarea
              ref={input}
              key={answer ? `a-${answer.question}` : 'q'}
              id="assistant-q"
              name="question"
              rows={2}
              maxLength={500}
              placeholder={t.placeholder}
              defaultValue={error && state && 'question' in state ? (state.question ?? '') : ''}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              className="block w-full resize-none rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-ink-500">{format(t.limitHint, { count: dailyLimit })}</p>
              <button
                disabled={pending}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Sparkles className="size-4" aria-hidden />
                )}
                {pending ? t.asking : t.ask}
              </button>
            </div>
          </form>
        </>
      )}

      <p className="mt-5 flex gap-2 text-xs leading-relaxed text-ink-500">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t.disclaimer}
      </p>
    </section>
  );
}
