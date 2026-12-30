'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { BellRing, Check, Circle, ExternalLink, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { TRACKER_STEPS, VISA_DECISIONS, trackerStep, type TrackerStep } from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import {
  deleteApplicationAction,
  startApplicationAction,
  updateApplicationAction,
  weeklyReminderAction,
} from '@/app/[locale]/visa/application-actions';
import type { ApplicationView } from '@/lib/visa-guide';

type T = Messages['visaGuide'];

const card = 'rounded-group bg-surface p-6 ring-1 ring-separator sm:p-7';

/**
 * "Mənim müraciətim": the user's own progress (step status and dates only; the appointment
 * date without time or place). Appointments are booked on the official site only.
 */
export function TrackerCard({
  t,
  destinationCode,
  initial,
  activeCount,
  maxActive,
  signedIn,
  signInHref,
  listHref,
  appointmentUrl,
}: {
  t: T;
  destinationCode: string;
  initial: ApplicationView | null;
  activeCount: number;
  maxActive: number;
  signedIn: boolean;
  signInHref: string;
  listHref: string;
  appointmentUrl: string | null;
}) {
  const [app, setApp] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const tt = t.tracker;

  const heading = (
    <h2 id="tracker" className="scroll-mt-24 text-lg font-bold">
      {t.sections.tracker}
    </h2>
  );

  if (!signedIn)
    return (
      <section aria-labelledby="tracker" className={card}>
        {heading}
        <p className="mt-2 text-sm text-ink-500">{tt.signIn}</p>
        <Link
          href={signInHref}
          className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
        >
          {tt.signInCta}
        </Link>
      </section>
    );

  const errorText = (code: string) =>
    code === 'limit' ? tt.limitReached : code === 'needChannel' ? tt.needChannel : tt.saveError;

  if (!app) {
    const full = activeCount >= maxActive;
    return (
      <section aria-labelledby="tracker" className={card}>
        {heading}
        <p className="mt-2 text-sm text-ink-500">{tt.empty}</p>
        {full ? (
          <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            {tt.limitReached}{' '}
            <Link href={listHref} className="font-semibold underline">
              {tt.limitLink}
            </Link>
          </p>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const r = await startApplicationAction(destinationCode).catch(() => null);
                if (r?.ok) setApp(r.application);
                else setError(errorText(r && !r.ok ? r.error : 'error'));
              })
            }
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {tt.start}
          </button>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {error}{' '}
            {error === tt.limitReached && (
              <Link href={listHref} className="font-semibold underline">
                {tt.limitLink}
              </Link>
            )}
          </p>
        )}
      </section>
    );
  }

  const save = (changes: Record<string, unknown>, optimistic: ApplicationView) => {
    const before = app;
    setApp(optimistic);
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const r = await updateApplicationAction(app.id, changes).catch(() => null);
      if (r?.ok) setApp(r.application);
      else {
        setApp(before);
        setError(errorText(r && !r.ok ? r.error : 'error'));
      }
    });
  };
  const withPosition = (a: ApplicationView): ApplicationView => ({
    ...a,
    position: trackerStep({
      documentsReadyAt: a.documentsReady ? new Date() : null,
      appointmentBookedAt: a.appointmentBooked ? new Date() : null,
      appointmentDate: a.appointmentDate,
      appliedAt: a.applied ? new Date() : null,
      decision: a.decision,
    }),
  });

  const pos = app.position;
  const stepDone: Record<TrackerStep, boolean> = pos.done;
  const toggle = (step: Exclude<TrackerStep, 'decision'>, on: boolean) => {
    const key = {
      documents: 'documentsReady',
      appointment: 'appointmentBooked',
      applied: 'applied',
    }[step] as 'documentsReady' | 'appointmentBooked' | 'applied';
    save({ [key]: on }, withPosition({ ...app, [key]: on }));
  };

  return (
    <section aria-labelledby="tracker" className={card} aria-busy={pending}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {heading}
        <p className="text-sm font-semibold text-ink-700">
          {format(tt.stepOf, { n: pos.number, total: pos.total })}
        </p>
      </div>
      {pos.next && (
        <p className="mt-1 text-sm text-ink-500">{format(tt.next, { step: tt.steps[pos.next] })}</p>
      )}

      <ol className="mt-4 space-y-3">
        {TRACKER_STEPS.map((step) => {
          const done = stepDone[step];
          const current = pos.next === step;
          // Phones: completed steps fold to one line until "Change" is tapped.
          const folded = done && !current && !expanded.has(step);
          return (
            <li
              key={step}
              aria-current={current ? 'step' : undefined}
              className={`rounded-2xl p-3 ring-1 ${current ? 'bg-brand-50/60 ring-brand-200' : 'bg-ink-50/60 ring-ink-100'}`}
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${
                    done
                      ? 'bg-emerald-600 text-on-fill'
                      : current
                        ? 'bg-surface ring-2 ring-brand-600'
                        : 'bg-surface ring-1 ring-ink-200'
                  }`}
                >
                  {done ? (
                    <Check className="size-4" />
                  ) : current ? (
                    <span className="size-2 rounded-full bg-brand-600" />
                  ) : (
                    <Circle className="size-3 text-ink-400" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink-900">
                      {tt.steps[step]}{' '}
                      <span className="text-xs font-medium text-ink-500">
                        {`(${done ? tt.done : current ? tt.current : tt.todo})`}
                      </span>
                    </p>
                    {done && !current && (
                      <button
                        type="button"
                        aria-expanded={!folded}
                        aria-controls={`step-${step}`}
                        onClick={() =>
                          setExpanded((cur) => {
                            const next = new Set(cur);
                            if (next.has(step)) next.delete(step);
                            else next.add(step);
                            return next;
                          })
                        }
                        className="-my-2 min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-surface sm:hidden"
                      >
                        {tt.change}
                      </button>
                    )}
                  </div>
                  <div id={`step-${step}`} className={folded ? 'hidden sm:block' : undefined}>
                    {step !== 'decision' ? (
                      <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-700">
                        <input
                          type="checkbox"
                          checked={done}
                          disabled={pending || app.decision !== 'pending'}
                          onChange={(e) => toggle(step, e.target.checked)}
                          className="size-5 rounded accent-brand-600"
                        />
                        {tt.markDone}
                      </label>
                    ) : (
                      <label className="mt-2 block text-sm text-ink-700">
                        {tt.decisionLabel}
                        <select
                          value={app.decision}
                          disabled={pending || (!app.applied && app.decision === 'pending')}
                          aria-describedby={!app.applied ? 'decision-hint' : undefined}
                          onChange={(e) => {
                            const decision = e.target.value as ApplicationView['decision'];
                            save({ decision }, withPosition({ ...app, decision }));
                          }}
                          className="mt-1 block min-h-11 w-full rounded-xl bg-surface px-3 text-sm ring-1 ring-ink-200"
                        >
                          {VISA_DECISIONS.map((d) => (
                            <option key={d} value={d}>
                              {tt.decisions[d]}
                            </option>
                          ))}
                        </select>
                        {!app.applied && (
                          <span id="decision-hint" className="mt-1 block text-xs text-ink-500">
                            {tt.decisionAfterApplied}
                          </span>
                        )}
                      </label>
                    )}
                    {step === 'appointment' && (
                      <div className="mt-2 space-y-2">
                        {appointmentUrl && !done && (
                          <a
                            href={appointmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${tt.bookOfficial} (${t.opensNewTab})`}
                            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                          >
                            {tt.bookOfficial} <ExternalLink className="size-4" aria-hidden />
                          </a>
                        )}
                        {done && (
                          <label className="block text-sm text-ink-700">
                            {tt.appointmentDate}
                            <input
                              type="date"
                              value={app.appointmentDate ?? ''}
                              disabled={pending}
                              onChange={(e) => {
                                const appointmentDate = e.target.value || null;
                                save({ appointmentDate }, { ...app, appointmentDate });
                              }}
                              className="mt-1 block min-h-11 w-full max-w-56 rounded-xl bg-surface px-3 text-sm ring-1 ring-ink-200"
                            />
                            <span className="mt-1 block text-xs text-ink-500">
                              {tt.appointmentHint}
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 space-y-2 border-t border-ink-100 pt-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={app.remindAppointment}
            disabled={pending}
            onChange={(e) =>
              save(
                { remindAppointment: e.target.checked },
                { ...app, remindAppointment: e.target.checked },
              )
            }
            className="size-5 rounded accent-brand-600"
          />
          {tt.remindAppointment}
        </label>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setNotice(null);
              const r = await weeklyReminderAction(destinationCode).catch(() => null);
              if (r?.ok) setNotice(tt.weeklyCreated);
              else
                setError(
                  r && !r.ok && r.error === 'limit' ? tt.reminderLimit : errorText(r?.error ?? ''),
                );
            })
          }
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 disabled:opacity-60"
        >
          <BellRing className="size-4" aria-hidden /> {tt.weekly}
        </button>
      </div>

      {(error || notice) && (
        <p
          role={error ? 'alert' : 'status'}
          className={`mt-3 text-sm ${error ? 'text-rose-700' : 'text-emerald-700'}`}
        >
          {error ?? notice}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-xs text-ink-500">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {tt.privacy}
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(tt.confirmRemove)) return;
            startTransition(async () => {
              const r = await deleteApplicationAction(app.id).catch(() => null);
              if (r?.ok) setApp(null);
              else setError(tt.saveError);
            });
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-rose-700 hover:bg-rose-50"
        >
          <Trash2 className="size-4" aria-hidden /> {tt.remove}
        </button>
      </div>
    </section>
  );
}
