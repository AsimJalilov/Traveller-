import Link from 'next/link';
import {
  AlertTriangle,
  BadgeEuro,
  CheckCircle2,
  CircleHelp,
  Clock,
  Plane,
  Signpost,
  XCircle,
} from 'lucide-react';
import type { FlightDisplayState } from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import type { BookingChangeView, FlightCardView } from '@/lib/flight-alerts';
import { FlightMenu } from './flight-menu';

const PILL: Record<FlightDisplayState, { cls: string; Icon: typeof Clock }> = {
  pending: { cls: 'bg-ink-50 text-ink-700 ring-ink-200', Icon: Clock },
  scheduled: { cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', Icon: CheckCircle2 },
  delayed: { cls: 'bg-amber-50 text-amber-800 ring-amber-200', Icon: AlertTriangle },
  departed: { cls: 'bg-tint-soft text-brand-700 ring-brand-200', Icon: Plane },
  landed: { cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', Icon: CheckCircle2 },
  cancelled: { cls: 'bg-rose-50 text-rose-800 ring-rose-200', Icon: XCircle },
  diverted: { cls: 'bg-rose-50 text-rose-800 ring-rose-200', Icon: Signpost },
  unknown: { cls: 'bg-ink-50 text-ink-700 ring-ink-200', Icon: CircleHelp },
};

/** State badge: icon + word, never colour alone. */
export function FlightStatePill({ state, text }: { state: FlightDisplayState; text: string }) {
  const { cls, Icon } = PILL[state];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-pill px-2.5 py-0.5 text-footnote font-semibold ring-1 ring-inset ${cls}`}
      data-testid="flight-state"
      data-state={state}
    >
      <Icon aria-hidden className="size-3.5" />
      {text}
    </span>
  );
}

/** A time that changed: new value bold, old struck through (with "əvvəl" for screen readers). */
function Time({ at, now, before }: { at: string | null; now: string | null; before: string }) {
  if (!at) return null;
  if (!now) return <time className="tabular-nums">{at}</time>;
  return (
    <>
      <time className="font-semibold tabular-nums">{now}</time>{' '}
      <s className="text-secondary-label tabular-nums">
        <span className="sr-only">{before} </span>
        {at}
      </s>
    </>
  );
}

export function FlightCard({
  f,
  t,
  locale,
  back,
  thresholds,
}: {
  f: FlightCardView;
  t: Messages['flightAlerts'];
  locale: string;
  back: string;
  thresholds: readonly number[];
}) {
  const route = f.from || f.to;
  return (
    <li
      className="rounded-group bg-grouped p-4 ring-1 ring-separator"
      data-testid="flight-card"
      data-flight={f.code}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
        >
          <Plane className="size-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-headline text-label">
              {f.number} <span className="font-normal text-secondary-label">· {f.dateText}</span>
            </h3>
            <FlightStatePill state={f.state} text={f.stateText} />
          </div>
          {route ? (
            <p className="mt-1 text-body text-label">
              <span className="font-medium">{f.from ?? t.airportUnknown}</span>{' '}
              <Time at={f.depTime} now={f.depNewTime} before={t.before} />
              <span aria-hidden>{' → '}</span>
              <span className="sr-only">{', '}</span>
              <span className="font-medium">{f.to ?? t.airportUnknown}</span>{' '}
              <Time at={f.arrTime} now={f.arrNewTime} before={t.before} />
              {f.dayShift ? (
                <span className="ml-1 text-footnote font-semibold text-secondary-label">
                  {f.dayShift}
                </span>
              ) : null}
              <span className="ml-1 text-footnote text-secondary-label">{`(${t.localTime})`}</span>
            </p>
          ) : null}
          {f.terminal || f.gate ? (
            <p className="mt-0.5 text-subhead text-secondary-label">
              {[
                f.terminal ? format(t.terminal, { value: f.terminal }) : null,
                f.gate ? format(t.gate, { value: f.gate }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
          {f.lines.map((l) => (
            <p key={l} className="mt-0.5 text-subhead text-secondary-label">
              {l}
            </p>
          ))}
          {f.note ? <p className="mt-1 text-subhead text-secondary-label">{f.note}</p> : null}
          {f.compensationHref ? (
            <div className="mt-2 text-subhead">
              <p className="text-label">{t.compensationHint}</p>
              <Link
                href={f.compensationHref}
                className="inline-flex min-h-11 items-center gap-1 font-semibold text-tint hover:underline"
                data-testid="flight-compensation"
              >
                <BadgeEuro aria-hidden className="size-4" />
                {t.compensation}
              </Link>
            </div>
          ) : null}
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-footnote text-secondary-label">
              {f.updatedText}
              {f.fromBooking ? ` · ${t.fromBooking}` : ''}
              {f.mock ? ` · ${t.mock}` : ''}
            </p>
            <FlightMenu
              flightId={f.id}
              locale={locale}
              back={back}
              current={f.delayThreshold}
              thresholds={thresholds}
              labels={{
                menu: `${t.menu}: ${f.number}`,
                threshold: t.thresholdMenu,
                option: t.form.thresholdOption,
                remove: t.remove,
                confirmTitle: t.removeConfirmTitle,
                confirmText: t.removeConfirm,
                cancel: t.form.cancel,
              }}
            />
          </div>
        </div>
      </div>
    </li>
  );
}

function Segments({ rows, struck }: { rows: BookingChangeView['removed']; struck?: boolean }) {
  return (
    <ul className="space-y-0.5">
      {rows.map((s, i) => (
        <li
          key={i}
          className={`text-subhead tabular-nums ${struck ? 'text-secondary-label line-through' : 'text-label font-medium'}`}
        >
          {`${s.flight} · ${s.day} · ${s.from} ${s.depTime} → ${s.to} ${s.arrTime}`}
        </li>
      ))}
    </ul>
  );
}

/** Airline-initiated change on a booking: before → now and what to do (never an accept button). */
export function BookingChangeCard({
  c,
  t,
  showBookingLink,
}: {
  c: BookingChangeView;
  t: Messages['flightAlerts'];
  showBookingLink?: boolean;
}) {
  const b = t.booking;
  return (
    <div
      className={`rounded-group p-4 ring-1 ${c.resolved ? 'bg-grouped ring-separator' : 'bg-amber-50 ring-amber-200'}`}
      data-testid="booking-change"
      data-kind={c.kind}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-headline text-label">
          {c.resolved ? (
            <CheckCircle2 aria-hidden className="size-5 text-emerald-700" />
          ) : (
            <AlertTriangle aria-hidden className="size-5 text-amber-800" />
          )}
          {c.title}
        </h3>
        <span className="rounded-pill bg-surface px-2.5 py-0.5 text-footnote font-semibold text-label ring-1 ring-separator">
          {c.statusText}
        </span>
      </div>
      <p className="mt-0.5 text-footnote text-secondary-label">{c.detectedText}</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-4">
        {c.removed.length ? (
          <>
            <dt className="text-footnote font-semibold text-secondary-label">{b.was}</dt>
            <dd>
              <Segments rows={c.removed} struck />
            </dd>
          </>
        ) : null}
        <dt className="text-footnote font-semibold text-secondary-label">{b.now}</dt>
        <dd>
          {c.added.length ? (
            <Segments rows={c.added} />
          ) : (
            <p className="text-subhead font-medium text-label">{b.cancelledText}</p>
          )}
        </dd>
      </dl>
      {!c.resolved ? (
        <div className="mt-3 border-t border-separator pt-3">
          <h4 className="text-subhead font-semibold text-label">{b.whatToDo}</h4>
          <p className="mt-1 text-subhead text-label">{b.guidance}</p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            {c.supportHref ? (
              <a
                href={c.supportHref}
                className="inline-flex min-h-11 items-center font-semibold text-tint hover:underline"
              >
                {b.support}
              </a>
            ) : null}
            {showBookingLink ? (
              <Link
                href={c.bookingHref}
                className="inline-flex min-h-11 items-center font-semibold text-tint hover:underline"
              >
                {b.seeBooking}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
