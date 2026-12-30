'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Flag, Pencil, ThumbsUp, Trash2 } from 'lucide-react';
import {
  TIP_REPORT_DETAILS_MAX,
  TRAVEL_TIP_REPORT_REASONS,
  type TipFieldError,
} from '@travelapp/core';
import { format, type Locale } from '@travelapp/i18n';
import { deleteTipAction, reportTipAction, voteTipAction } from '@/app/[locale]/tips/actions';
import { Confirm, ErrorText, Spinner, btn } from '@/components/expenses/expense-ui';
import { track } from '@/lib/track';
import { tipCodeText, tipFieldErrorText } from '@/lib/travel-tips-text';
import type { TipsT } from './ui';

/** "Faydalı" toggle (aria-pressed; the count is part of the name). */
export function VoteButton({
  t,
  tipId,
  initialCount,
  initialVoted,
  signInHref,
}: {
  t: TipsT;
  tipId: string;
  initialCount: number;
  initialVoted: boolean;
  /** Set when signed out: the button opens sign-in. */
  signInHref?: string;
}) {
  const router = useRouter();
  const [count, setCount] = useState(initialCount);
  const [voted, setVoted] = useState(initialVoted);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = format(voted ? t.voted : t.vote, { count });
  const click = () => {
    if (signInHref) return router.push(signInHref);
    start(async () => {
      setError(null);
      const next = !voted;
      // Optimistic; rolled back on failure.
      setVoted(next);
      setCount((c) => c + (next ? 1 : -1));
      try {
        const r = await voteTipAction(tipId, next);
        if (r.ok) {
          if (next) track('travel_tip_voted', { on: 1 });
          setCount(r.helpfulCount ?? 0);
          setVoted(!!r.voted);
        } else {
          setVoted(!next);
          setCount((c) => c + (next ? -1 : 1));
          setError(tipCodeText(t, r.error));
        }
      } catch {
        setVoted(!next);
        setCount((c) => c + (next ? -1 : 1));
        setError(t.errors.network);
      }
    });
  };
  return (
    <div>
      <button
        type="button"
        onClick={click}
        aria-pressed={signInHref ? undefined : voted}
        aria-label={format(t.voteA11y, { count })}
        title={signInHref ? t.voteSignIn : undefined}
        disabled={pending}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${voted ? 'bg-brand-50 text-brand-800 ring-brand-600' : 'bg-surface text-ink-900 ring-ink-200 hover:bg-ink-50'}`}
      >
        <ThumbsUp
          aria-hidden
          className={`size-4 ${voted ? 'fill-brand-600 text-brand-700' : ''}`}
        />
        {label}
      </button>
      <ErrorText text={error} />
    </div>
  );
}

/** "Şikayət et": inline reason radios + optional details; after sending the button is disabled. */
export function ReportTip({
  t,
  tipId,
  initialReported,
  signInHref,
}: {
  t: TipsT;
  tipId: string;
  initialReported: boolean;
  signInHref?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(initialReported);
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<TipFieldError[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (reported)
    return (
      <div>
        <button type="button" disabled className={`${btn.ghost} text-ink-500`}>
          <Flag aria-hidden className="size-4" />
          {t.reported}
        </button>
        {sent && (
          <p role="status" className="mt-1 text-sm font-semibold text-emerald-700">
            {t.reportSent}
          </p>
        )}
      </div>
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      try {
        const r = await reportTipAction(tipId, { reason, details });
        if (r.ok) {
          track('travel_tip_reported', { reason });
          setReported(true);
          setSent(true);
          if (r.hidden) router.refresh();
        } else if (r.error === 'already_reported') {
          setReported(true);
        } else {
          setErrors(r.errors ?? []);
          setError(r.errors?.length ? null : tipCodeText(t, r.error));
        }
      } catch {
        setError(t.errors.network);
      }
    });
  };
  const err = (f: 'reason' | 'details') => {
    const e = errors.find((x) => x.field === f);
    return e ? tipFieldErrorText(t, e, '') : null;
  };

  return (
    // Sits next to "Faydalı" while closed; the open form takes the full row.
    <div className={open ? 'w-full' : undefined}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => (signInHref ? router.push(signInHref) : setOpen((o) => !o))}
        className={`${btn.ghost} text-ink-700`}
      >
        <Flag aria-hidden className="size-4" />
        {t.report}
      </button>
      {open && (
        <form onSubmit={submit} className="mt-3 rounded-2xl bg-surface p-4 ring-1 ring-ink-200">
          <fieldset>
            <legend className="font-semibold text-ink-900">{t.reportTitle}</legend>
            <div className="mt-2 space-y-1">
              {TRAVEL_TIP_REPORT_REASONS.map((r) => (
                <label key={r} className="flex min-h-11 items-center gap-3 text-sm text-ink-900">
                  <input
                    type="radio"
                    name="reason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="size-5 accent-brand-600"
                  />
                  {t.reportReasons[r]}
                </label>
              ))}
            </div>
            {err('reason') && (
              <p className="mt-1 text-sm font-semibold text-rose-700">{err('reason')}</p>
            )}
          </fieldset>
          <label htmlFor={`report-${tipId}`} className="mt-3 block text-sm font-semibold">
            {t.reportDetails}
          </label>
          <p id={`report-${tipId}-hint`} className="text-sm text-ink-500">
            {t.reportDetailsHint}
          </p>
          <textarea
            id={`report-${tipId}`}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={TIP_REPORT_DETAILS_MAX + 50}
            rows={3}
            aria-describedby={`report-${tipId}-hint`}
            aria-invalid={err('details') ? true : undefined}
            className="mt-1.5 block w-full rounded-xl border-0 bg-surface px-3 py-2 text-base ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none"
          />
          {err('details') && (
            <p className="mt-1 text-sm font-semibold text-rose-700">{err('details')}</p>
          )}
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className={btn.secondary} onClick={() => setOpen(false)}>
              {t.cancel}
            </button>
            <button type="submit" disabled={pending} className={btn.primary}>
              <Spinner on={pending} />
              {t.reportSubmit}
            </button>
          </div>
          <ErrorText text={error} />
        </form>
      )}
    </div>
  );
}

/** Author actions: edit (published only) and delete with a confirm dialog. */
export function OwnerActions({
  t,
  locale,
  tipId,
  canEdit,
  afterDelete,
}: {
  t: TipsT;
  locale: Locale;
  tipId: string;
  canEdit: boolean;
  /** Where to go after deleting (default: Mənim məsləhətlərim). */
  afterDelete?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const del = () =>
    start(async () => {
      try {
        const r = await deleteTipAction(tipId);
        if (r.ok) {
          setOpen(false);
          router.push(afterDelete ?? `/${locale}/tips/mine?deleted=1`);
          router.refresh();
        } else setError(tipCodeText(t, r.error));
      } catch {
        setError(t.errors.network);
      }
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canEdit && (
        <Link href={`/${locale}/tips/${tipId}/edit`} className={btn.secondary}>
          <Pencil aria-hidden className="size-4" />
          {t.edit}
        </Link>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${btn.ghost} text-rose-700 hover:bg-rose-50`}
      >
        <Trash2 aria-hidden className="size-4" />
        {t.delete}
      </button>
      <Confirm
        open={open}
        onClose={() => setOpen(false)}
        title={t.delete}
        text={t.deleteConfirm}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onConfirm={del}
        pending={pending}
        danger
      />
      <ErrorText text={error} />
    </div>
  );
}
