'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  Copy,
  Flag,
  LayoutGrid,
  Loader2,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  User,
  Users,
} from 'lucide-react';
import { DISCOUNT_REPORT_REASONS, spacedCode } from '@travelapp/core';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import {
  claimCodeAction,
  feedbackAction,
  reportCodeAction,
  revealCodeAction,
  type DcActionResult,
} from '@/app/[locale]/discount-codes/actions';
import {
  ErrorText,
  Sheet,
  Spinner,
  ToastText,
  btn,
  copyText,
} from '@/components/expenses/expense-ui';
import type { CardCode } from '@/lib/discount-codes';
import { CATEGORY_ICONS } from './ui';
import { track } from '@/lib/track';

export type DcT = Messages['discountCodes'];

/** Message for an action error code; `rate_limited` and the rest come from the spec copy. */
export function actionErrorText(t: DcT, r: Extract<DcActionResult, { ok: false }>): string {
  const map: Record<string, string> = {
    rate_limited: t.errors.rateLimited,
    already_claimed: t.errors.alreadyClaimed,
    claim_limit: t.errors.claimLimit,
    suspended: t.errors.suspended,
    not_found: t.errors.gone,
    not_revealed: t.errors.notRevealed,
    own_code: t.errors.ownCode,
    already_reported: t.report.already,
  };
  return map[r.error] ?? t.errors.actionError;
}

export function ExpiryText({
  t,
  locale,
  label,
  left,
}: {
  t: DcT;
  locale: Locale;
  label: string;
  left: number;
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{label}</span>
      {left >= 0 && left <= 7 && (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-900">
          <CalendarClock aria-hidden className="size-4" />
          {left === 0 ? t.endsToday : plural(locale, t.daysLeft, left)}
        </span>
      )}
    </span>
  );
}

export function KindBadge({ t, kind }: { t: DcT; kind: 'public' | 'single_use' }) {
  return kind === 'public' ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">
      <Users aria-hidden className="size-3.5" />
      {t.kind.public}
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
      <Ticket aria-hidden className="size-3.5" />
      {t.kind.single_use}
    </span>
  );
}

export function CategoryLine({ t, category }: { t: DcT; category: string }) {
  const Icon = CATEGORY_ICONS[category] ?? LayoutGrid;
  return (
    <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-500 uppercase">
      <Icon aria-hidden className="size-4" />
      {(t.categories as Record<string, string>)[category] ?? category}
    </p>
  );
}

export function FeedbackSummary({ t, worked, failed }: { t: DcT; worked: number; failed: number }) {
  if (!worked && !failed) return <p className="text-sm text-ink-500">{t.feedback.none}</p>;
  return (
    <p className="flex items-start gap-1.5 text-sm text-ink-700">
      <ThumbsUp aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-700" />
      {format(t.feedback.summary, { worked, failed })}
    </p>
  );
}

export function StalePill({ t }: { t: DcT }) {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
      <AlertTriangle aria-hidden className="size-3.5" />
      {t.stale}
    </p>
  );
}

/** The code box: masked (6 dots, whatever the length) or revealed, with an aria-live line. */
export function CodeBox({ t, code }: { t: DcT; code: string | null }) {
  return code ? (
    <span className="block min-w-0 rounded-xl bg-ink-50 px-3 py-2 font-mono text-lg tracking-widest break-all text-ink-900 border border-dashed border-ink-200 select-all">
      {code}
    </span>
  ) : (
    <span
      role="img"
      aria-label={t.maskedA11y}
      className="block rounded-xl bg-ink-50 px-3 py-2 font-mono text-lg tracking-widest text-ink-700 border border-dashed border-ink-200"
    >
      {'••••••'}
    </span>
  );
}

function ReportSheet({
  t,
  card,
  open,
  onClose,
  onDone,
}: {
  t: DcT;
  card: CardCode;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const detailsId = useId();
  const submit = () =>
    start(async () => {
      setError(null);
      setFieldError(null);
      if (!reason) {
        setError(t.errors.reasonRequired);
        return;
      }
      const r = await reportCodeAction(card.id, { reason, details });
      if (!r.ok) {
        const fe = r.errors?.details;
        if (fe) {
          const base = (t.errors as Record<string, string>)[fe] ?? t.errors.invalid;
          const m = r.matches?.details;
          setFieldError(m ? `${base} ${format(t.errors.noLinksMatch, { match: m })}` : base);
        } else setError(actionErrorText(t, r));
        return;
      }
      track('discount_code_reported', {
        category: card.category,
        kind: card.kind,
        percent: card.percent,
      });
      onDone();
    });
  return (
    <Sheet open={open} onClose={onClose} title={t.report.title} closeLabel={t.dismiss}>
      <p className="-mt-2 text-sm text-ink-500">
        {card.brand} · {format(t.percentValue, { n: card.percent })}
      </p>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-ink-700">{t.report.reasonLegend}</legend>
        <div className="mt-2 grid gap-2">
          {DISCOUNT_REPORT_REASONS.map((r) => (
            <label
              key={r}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-brand-500"
            >
              <input
                type="radio"
                name={`reason-${card.id}`}
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="accent-brand-600"
              />
              {t.report.reasons[r]}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={detailsId} className="mt-4 block text-sm font-medium text-ink-700">
        {t.report.details}
      </label>
      <textarea
        id={detailsId}
        rows={3}
        maxLength={500}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={fieldError ? `${detailsId}-err` : undefined}
        className="mt-1.5 block w-full rounded-xl border-0 bg-white px-3 py-2 text-base ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none aria-[invalid=true]:ring-rose-400"
      />
      {fieldError && (
        <p
          id={`${detailsId}-err`}
          className="mt-1.5 flex items-start gap-1.5 text-sm text-rose-700"
        >
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {fieldError}
        </p>
      )}
      <ErrorText text={error} />
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className={`${btn.primary} mt-5 w-full`}
      >
        <Spinner on={pending} />
        {t.report.submit}
      </button>
    </Sheet>
  );
}

/**
 * One code (list, detail): brand title, then code, expiry, percent, conditions in the owner's
 * order; reveal / claim / copy, feedback after a reveal, report. No outbound links; user text
 * is plain text.
 */
export function DiscountCodeCard({
  t,
  locale,
  card: initial,
  signInHref,
  signedIn,
  variant = 'list',
  onGone,
  backHref,
}: {
  t: DcT;
  locale: Locale;
  card: CardCode;
  signInHref: string;
  signedIn: boolean;
  variant?: 'list' | 'detail';
  /** List: the card left the list (claimed by someone else). */
  onGone?: (id: string) => void;
  /** The filtered list URL, kept by the detail page's back link. */
  backHref?: string;
}) {
  const [card, setCard] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [pending, start] = useTransition();
  const [fbPending, startFb] = useTransition();
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const pct = format(t.percentValue, { n: card.percent });
  const detail = variant === 'detail';
  const Heading = detail ? 'h1' : 'h2';

  useEffect(() => {
    if (!toast) return;
    const x = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(x);
  }, [toast]);
  useEffect(() => {
    if (!waiting) return;
    // Rate-limited: the button rests for 60 s ("1 dəqiqə gözləyin").
    const x = setTimeout(() => setWaiting(false), 60_000);
    return () => clearTimeout(x);
  }, [waiting]);
  useEffect(() => {
    if (!lost || detail) return;
    const x = setTimeout(() => onGone?.(card.id), 4000);
    return () => clearTimeout(x);
  }, [lost, detail, onGone, card.id]);

  const handle = (r: DcActionResult) => {
    if (r.ok) return true;
    if (r.error === 'unauthorized') {
      router.push(signInHref);
      return false;
    }
    if (r.error === 'already_claimed') {
      setLost(true);
      return false;
    }
    if (r.error === 'rate_limited') setWaiting(true);
    setError(actionErrorText(t, r));
    return false;
  };

  const reveal = () =>
    start(async () => {
      setError(null);
      const r =
        card.kind === 'single_use'
          ? await claimCodeAction(card.id)
          : await revealCodeAction(card.id);
      if (!handle(r) || !r.ok || !r.code) return;
      const code = r.code;
      setCard((c) => ({ ...c, code, revealed: true, claimedByViewer: c.kind === 'single_use' }));
      setAnnounce(format(t.codeA11y, { spaced: spacedCode(code) }));
      track(card.kind === 'single_use' ? 'discount_code_claimed' : 'discount_code_revealed', {
        category: card.category,
        kind: card.kind,
        percent: card.percent,
      });
    });

  const copy = async () => {
    if (!card.code) return;
    const ok = await copyText(card.code);
    if (ok) {
      setCopied(true);
      setAnnounce(t.copied);
      setTimeout(() => setCopied(false), 2000);
    } else setError(t.copyFailed);
  };

  const give = (result: 'worked' | 'failed') =>
    startFb(async () => {
      setError(null);
      const prev = card.feedback;
      if (prev === result) return;
      const r = await feedbackAction(card.id, result);
      if (!handle(r)) return;
      setCard((c) => {
        const worked = c.worked + (result === 'worked' ? 1 : 0) - (prev === 'worked' ? 1 : 0);
        const failed = c.failed + (result === 'failed' ? 1 : 0) - (prev === 'failed' ? 1 : 0);
        return { ...c, feedback: result, worked, failed };
      });
      setToast(t.feedback.saved);
      track('discount_code_feedback', {
        category: card.category,
        kind: card.kind,
        percent: card.percent,
      });
    });

  const longCode = (card.code?.length ?? 0) > 14;
  const mainAction = card.isOwner ? null : card.code ? (
    <button
      type="button"
      onClick={copy}
      aria-label={format(t.copyA11y, { brand: card.brand })}
      className={`${btn.secondary} shrink-0`}
    >
      {copied ? (
        <Check aria-hidden className="size-4 text-emerald-700" />
      ) : (
        <Copy aria-hidden className="size-4" />
      )}
      {copied ? t.copied : t.copy}
    </button>
  ) : lost ? null : signedIn ? (
    <button
      type="button"
      onClick={reveal}
      disabled={pending || waiting}
      aria-label={format(card.kind === 'single_use' ? t.claimA11y : t.revealA11y, {
        brand: card.brand,
        percent: card.percent,
      })}
      className={`${btn.primary} shrink-0`}
    >
      {pending && (
        <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      )}
      {waiting
        ? t.errors.waitMinute
        : pending
          ? t.revealing
          : card.kind === 'single_use'
            ? t.claim
            : t.reveal}
    </button>
  ) : (
    <Link
      href={signInHref}
      aria-label={format(card.kind === 'single_use' ? t.claimA11y : t.revealA11y, {
        brand: card.brand,
        percent: card.percent,
      })}
      className={`${btn.primary} shrink-0`}
    >
      {card.kind === 'single_use' ? t.claim : t.reveal}
    </Link>
  );

  const canFeedback =
    !card.isOwner && !!card.code && (card.kind === 'public' || card.claimedByViewer);

  return (
    <article
      ref={ref}
      aria-labelledby={titleId}
      data-testid="dc-card"
      data-code-id={card.id}
      tabIndex={-1}
      className={`flex h-full flex-col rounded-card bg-white p-5 shadow-soft ring-1 ring-ink-100 sm:p-6 ${detail ? '' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <CategoryLine t={t} category={card.category} />
        <KindBadge t={t} kind={card.kind} />
      </div>
      <Heading
        id={titleId}
        className={`mt-1 font-bold break-words text-ink-900 ${detail ? 'text-2xl' : 'text-xl'}`}
      >
        {detail ? (
          card.brand
        ) : (
          <Link
            href={`/${locale}/discount-codes/${card.id}${backHref ? `?back=${encodeURIComponent(backHref)}` : ''}`}
            className="inline-flex min-h-11 items-center hover:underline focus-visible:underline"
          >
            {card.brand}
          </Link>
        )}
      </Heading>
      {card.isOwner && (
        <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
          <User aria-hidden className="size-3.5" />
          {t.yours}
        </p>
      )}
      {card.claimedByViewer && (
        <p className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
          <Ticket aria-hidden className="size-3.5" />
          {t.claimedByYou}
        </p>
      )}

      <dl className="mt-4 space-y-3 text-sm">
        <div className="sm:grid sm:grid-cols-[8rem_1fr] sm:gap-3">
          <dt className="font-medium text-ink-500">{t.card.code}</dt>
          <dd className="mt-1 sm:mt-0">
            <div
              className={`flex gap-2 ${longCode ? 'flex-col' : 'flex-col min-[420px]:flex-row min-[420px]:items-center'}`}
            >
              <div className="min-w-0 flex-1">
                <CodeBox t={t} code={card.code} />
              </div>
              {mainAction}
            </div>
            <span aria-live="polite" className="sr-only">
              {announce}
            </span>
            {lost && (
              <div className="mt-2 rounded-xl bg-ink-50 p-3 text-sm text-ink-700">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Ticket aria-hidden className="size-4" />
                  {t.claimedLabel}
                </p>
                <p className="mt-1">{t.errors.alreadyClaimed}</p>
                {!detail && (
                  <button
                    type="button"
                    onClick={() => onGone?.(card.id)}
                    className={`${btn.ghost} mt-1 -ml-3`}
                  >
                    {t.dismiss}
                  </button>
                )}
              </div>
            )}
            {!card.code && !lost && card.kind === 'single_use' && !card.isOwner && (
              <p className="mt-2 text-sm text-ink-500">{t.claimHint}</p>
            )}
            <ErrorText text={error} />
          </dd>
        </div>
        <div className="sm:grid sm:grid-cols-[8rem_1fr] sm:gap-3">
          <dt className="font-medium text-ink-500">{t.card.expiry}</dt>
          <dd className="mt-1 text-ink-900 sm:mt-0">
            <ExpiryText t={t} locale={locale} label={card.expiryLabel} left={card.daysLeft} />
          </dd>
        </div>
        <div className="sm:grid sm:grid-cols-[8rem_1fr] sm:items-center sm:gap-3">
          <dt className="font-medium text-ink-500">{t.card.percent}</dt>
          <dd className="mt-1 sm:mt-0">
            <span
              aria-label={format(t.percentA11y, { n: card.percent })}
              className="text-2xl font-bold text-brand-700 tabular-nums"
            >
              {pct}
            </span>
          </dd>
        </div>
        <div className="sm:grid sm:grid-cols-[8rem_1fr] sm:gap-3">
          <dt className="font-medium text-ink-500">{t.card.conditions}</dt>
          <dd className="mt-1 sm:mt-0">
            <p
              id={`${titleId}-cond`}
              className={`whitespace-pre-line break-words text-ink-900 ${!detail && !expanded ? 'line-clamp-3' : ''}`}
            >
              {card.conditions}
            </p>
            {!detail && card.conditions.length > 110 && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${titleId}-cond`}
                onClick={() => setExpanded((v) => !v)}
                className="-ml-1 min-h-11 px-1 text-sm font-semibold text-brand-700 hover:underline"
              >
                {expanded ? t.readLess : t.readMore}
              </button>
            )}
          </dd>
        </div>
      </dl>

      {canFeedback && (
        <div className="mt-4 rounded-xl bg-ink-50 p-3">
          <p className="text-sm font-semibold text-ink-900">{t.feedback.question}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(['worked', 'failed'] as const).map((r) => {
              const on = card.feedback === r;
              const Icon = r === 'worked' ? ThumbsUp : ThumbsDown;
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  disabled={fbPending}
                  onClick={() => give(r)}
                  className={on ? btn.primary : btn.secondary}
                >
                  {on ? (
                    <Check aria-hidden className="size-4" />
                  ) : (
                    <Icon aria-hidden className="size-4" />
                  )}
                  {t.feedback[r]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto pt-4">
        <div className="space-y-2 border-t border-ink-100 pt-4">
          {card.stale && <StalePill t={t} />}
          <FeedbackSummary t={t} worked={card.worked} failed={card.failed} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm text-ink-500">
              <BadgeCheck aria-hidden className="size-4 shrink-0 text-brand-700" />
              {plural(locale, t.posterLine, card.posterWorked)}
            </p>
            {card.isOwner ? (
              <Link href={`/${locale}/discount-codes/mine`} className={btn.ghost}>
                {t.mine}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            ) : signedIn ? (
              <button
                type="button"
                disabled={card.reported}
                onClick={() => setReportOpen(true)}
                aria-label={
                  card.reported
                    ? t.report.done
                    : format(t.report.openA11y, { brand: card.brand, percent: card.percent })
                }
                className={`${btn.ghost} text-ink-700 disabled:opacity-100 disabled:text-ink-500`}
              >
                <Flag aria-hidden className="size-4" />
                {card.reported ? t.report.done : t.report.open}
              </button>
            ) : (
              <Link href={signInHref} className={`${btn.ghost} text-ink-700`}>
                <Flag aria-hidden className="size-4" />
                {t.report.open}
              </Link>
            )}
          </div>
        </div>
      </div>
      {signedIn && !card.isOwner && (
        <ReportSheet
          t={t}
          card={card}
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          onDone={() => {
            setReportOpen(false);
            setCard((c) => ({ ...c, reported: true }));
            setToast(t.report.sent);
          }}
        />
      )}
      <ToastText text={toast} />
    </article>
  );
}
