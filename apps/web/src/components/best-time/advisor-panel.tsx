'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Info, Loader2, Send, Sparkles } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import {
  askAdvisor,
  getAdvisorExplanation,
  type AskState,
  type ExplainState,
} from '@/app/[locale]/best-time/actions';
import { AnswerBubble, QuestionBubble } from '@/components/assistant-ui';
import { OPEN_MONTH_EVENT } from './month-bars';

type A = Messages['advisor'];
type SuggestId = keyof A['suggest'];

interface Turn {
  id: number;
  q: string;
  state: 'pending' | 'answered' | 'unknown' | 'error';
  text: string;
  months: string[];
}

const VISIBLE_TURNS = 3;
const MAX = 300;

/**
 * AI explanation + follow-up questions. The card above never depends on it; the paragraph is
 * free and shared; questions count toward the daily limit. History stays on this page only.
 */
export function AdvisorPanel({
  locale,
  qs,
  t,
  allowance,
  hasHoliday,
  monthLabels,
  calendarHref,
  premiumHref,
}: {
  locale: string;
  /** Outlook query string (to, from, nights, travellers, style). */
  qs: string;
  t: A;
  allowance: { left: number; limit: number; premium: boolean; resetAt: string | null };
  hasHoliday: boolean;
  monthLabels: Record<string, string>;
  calendarHref: string;
  premiumHref: string;
}) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const seq = useRef(0);
  const [explain, setExplain] = useState<ExplainState | null>(null);
  const [reload, setReload] = useState(0);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [trimmed, setTrimmed] = useState(false);
  const [asked, setAsked] = useState<SuggestId[]>([]);
  const [left, setLeft] = useState(allowance.left);
  const timeOf = (iso?: string | null) =>
    iso
      ? new Intl.DateTimeFormat([locale, 'az'], {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Baku',
        }).format(new Date(iso))
      : '';
  const [blocked, setBlocked] = useState<
    null | { kind: 'limit'; time: string } | { kind: 'global' }
  >(() => (allowance.left <= 0 ? { kind: 'limit', time: timeOf(allowance.resetAt) } : null));
  const [hint, setHint] = useState<null | 'tooShort' | 'tooLong' | 'tooFast'>(null);
  const [text, setText] = useState('');
  const busy = turns.some((x) => x.state === 'pending');

  useEffect(() => {
    let live = true;
    getAdvisorExplanation(locale, qs)
      .then((r) => live && setExplain(r))
      .catch(() => live && setExplain({ ok: false, error: 'unavailable' }));
    return () => {
      live = false;
    };
  }, [locale, qs, reload]);

  async function send(question: string, suggestion?: SuggestId, retryId?: number) {
    const q = question.trim();
    if (q.length < 3) return setHint('tooShort');
    if (q.length > MAX) return setHint('tooLong');
    setHint(null);
    const history = turns
      .filter((x) => x.state === 'answered' || x.state === 'unknown')
      .slice(-VISIBLE_TURNS)
      .map((x) => ({ q: x.q, a: x.state === 'answered' ? x.text : t.unknown }));
    const tid = retryId ?? ++seq.current;
    setTurns((prev) => {
      const base = retryId
        ? prev.map((x) => (x.id === tid ? { ...x, state: 'pending' as const } : x))
        : [...prev, { id: tid, q, state: 'pending' as const, text: '', months: [] }];
      if (base.length > VISIBLE_TURNS) setTrimmed(true);
      return base.slice(-VISIBLE_TURNS);
    });
    let r: AskState;
    try {
      r = await askAdvisor(locale, qs, q, history);
    } catch {
      r = { ok: false, error: 'unavailable' };
    }
    const done = (patch: Partial<Turn>) =>
      setTurns((prev) => prev.map((x) => (x.id === tid ? { ...x, ...patch } : x)));
    if (r.ok) {
      done({ state: r.status, text: r.text, months: r.months });
      setLeft(r.remaining);
      if (suggestion) setAsked((a) => [...a, suggestion]);
      if (!suggestion) setText('');
      if (r.remaining <= 0) setBlocked({ kind: 'limit', time: timeOf(r.resetAt) });
    } else if (r.error === 'unavailable' || r.error === 'invalid' || r.error === 'signIn') {
      done({ state: 'error' });
    } else {
      setTurns((prev) => prev.filter((x) => x.id !== tid));
      if (r.error === 'limit') {
        setLeft(0);
        setBlocked({ kind: 'limit', time: timeOf(r.resetAt) });
      } else if (r.error === 'limit_global') setBlocked({ kind: 'global' });
      else if (r.error === 'too_fast') setHint('tooFast');
      else if (r.error === 'too_long') setHint('tooLong');
      else setHint('tooShort');
    }
    input.current?.focus();
  }

  const suggestions = (Object.keys(t.suggest) as SuggestId[]).filter(
    (k) => !asked.includes(k) && (k !== 'holiday' || hasHoliday),
  );
  const tooShort = text.trim().length < 3;
  const counter =
    left === 1 ? t.remainingOne : format(t.remaining, { left, limit: allowance.limit });

  return (
    <section
      aria-labelledby={`${id}-h`}
      className="rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 sm:p-6"
    >
      <h2
        id={`${id}-h`}
        className="flex flex-wrap items-center gap-2 text-lg font-bold text-ink-900"
      >
        <Sparkles aria-hidden className="size-5 text-brand-600" />
        {t.label}
        <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-700">
          {t.provider}
        </span>
      </h2>

      <div className="mt-3" aria-live="polite">
        {!explain ? (
          <div aria-busy className="space-y-2">
            <span className="sr-only">{t.loading}</span>
            {[100, 92, 70].map((w) => (
              <span key={w} className="block h-3.5 rounded bg-ink-100" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : explain.ok ? (
          <>
            <p lang={locale} className="leading-relaxed text-ink-900">
              {explain.text}
            </p>
            {explain.fallback && <p className="mt-1.5 text-xs text-ink-500">{t.fallbackNote}</p>}
          </>
        ) : (
          <div role="alert" className="text-sm text-ink-700">
            <p>{t.error.unavailable}</p>
            <button
              type="button"
              onClick={() => {
                setExplain(null);
                setReload((n) => n + 1);
              }}
              className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-white px-3.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
            >
              {t.retry}
            </button>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-ink-500">{t.source}</p>
      <p className="mt-1 flex gap-1.5 text-xs text-ink-500">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {t.disclaimer}
      </p>

      {(turns.length > 0 || trimmed) && (
        <div aria-live="polite" className="mt-5 space-y-3">
          {trimmed && <p className="text-center text-xs text-ink-500">{t.historyTrimmed}</p>}
          {turns.map((x) => (
            <div key={x.id} className="space-y-3">
              <QuestionBubble you={t.you}>{x.q}</QuestionBubble>
              {x.state === 'error' ? (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800 ring-1 ring-rose-200"
                >
                  <p>{t.error.unavailable}</p>
                  <button
                    type="button"
                    onClick={() => send(x.q, undefined, x.id)}
                    className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-white px-3.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                  >
                    {t.retry}
                  </button>
                </div>
              ) : (
                <AnswerBubble lang={locale}>
                  {x.state === 'pending' ? (
                    <span className="inline-flex items-center gap-2 text-ink-700">
                      <Loader2
                        aria-hidden
                        className="size-4 animate-spin motion-reduce:animate-none"
                      />
                      {t.answering}
                    </span>
                  ) : x.state === 'answered' ? (
                    <>
                      <p className="leading-relaxed whitespace-pre-line text-ink-900">{x.text}</p>
                      {x.months.some((m) => monthLabels[m]) && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {x.months
                            .filter((m) => monthLabels[m])
                            .map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  window.dispatchEvent(
                                    new CustomEvent(OPEN_MONTH_EVENT, { detail: m }),
                                  )
                                }
                                className="inline-flex min-h-11 items-center rounded-full bg-white px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                              >
                                {format(t.monthLink, { month: monthLabels[m] ?? m })}
                              </button>
                            ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-ink-900">{t.unknown}</p>
                      <Link
                        href={calendarHref}
                        className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline"
                      >
                        {t.unknownLink}
                      </Link>
                    </>
                  )}
                </AnswerBubble>
              )}
            </div>
          ))}
        </div>
      )}

      {blocked ? (
        <div
          role="status"
          className="mt-5 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700 ring-1 ring-ink-100"
        >
          {blocked.kind === 'global' ? (
            t.error.global
          ) : (
            <>
              <p>{format(t.error.limit, { limit: allowance.limit, time: blocked.time || '—' })}</p>
              {!allowance.premium && (
                <Link
                  href={premiumHref}
                  className="mt-1 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
                >
                  {t.premiumMore}
                </Link>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {suggestions.length > 0 && (
            <div role="group" aria-label={t.suggestTitle} className="mt-5 flex flex-wrap gap-2">
              {suggestions.map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => send(t.suggest[k], k)}
                  className="inline-flex min-h-11 items-center rounded-full bg-white px-3.5 text-left text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50 disabled:opacity-60"
                >
                  {t.suggest[k]}
                </button>
              ))}
            </div>
          )}
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <label htmlFor={`${id}-q`} className="block text-sm font-semibold text-ink-700">
              {t.inputLabel}
            </label>
            <textarea
              ref={input}
              id={`${id}-q`}
              rows={2}
              maxLength={MAX}
              value={text}
              placeholder={t.placeholder}
              onChange={(e) => {
                setText(e.target.value);
                if (hint) setHint(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!busy) void send(text);
                }
              }}
              aria-describedby={`${id}-hint`}
              className="mt-1.5 block w-full resize-none rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
            <div className="mt-2 flex items-start justify-between gap-3">
              <p id={`${id}-hint`} className="min-h-5 text-xs text-ink-700">
                {hint === 'tooFast'
                  ? t.error.tooFast
                  : hint === 'tooLong'
                    ? t.error.tooLong
                    : hint === 'tooShort' || (text.length > 0 && tooShort)
                      ? t.error.tooShort
                      : text.length >= 250
                        ? format(t.charCount, { count: text.length })
                        : ''}
              </p>
              <button
                type="submit"
                disabled={busy || tooShort}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Send aria-hidden className="size-4" />
                )}
                {t.send}
              </button>
            </div>
          </form>
          <p className="mt-3 text-xs text-ink-500" title={t.freeExplain}>
            {counter}
            <span className="sr-only"> — {t.freeExplain}</span>
          </p>
          {!allowance.premium && (
            <Link
              href={premiumHref}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-700 hover:underline"
            >
              {t.premiumMore}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
