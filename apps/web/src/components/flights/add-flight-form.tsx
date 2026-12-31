'use client';

import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2, Plus } from 'lucide-react';
import { format, type Messages } from '@travelapp/i18n';
import { Button, buttonClass } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { addFlightAction, type AddFlightState } from '@/app/[locale]/trips/flight-actions';

function Submit({ t }: { t: Messages['flightAlerts']['form'] }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass({ variant: 'filled' })}>
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
      {pending ? t.saving : t.submit}
    </button>
  );
}

const FIELD =
  'mt-1 block min-h-11 w-full rounded-control bg-surface px-3 text-body text-label ring-1 ring-separator focus:outline-2 focus:outline-tint aria-[invalid=true]:ring-destructive';

/**
 * "Uçuş əlavə et": flight number, local departure date (trip start − 1 … end + 1) and the delay
 * threshold. Opens in place; errors are announced politely and shown under their field.
 */
export function AddFlightForm({
  t,
  locale,
  tripId,
  window,
  thresholds,
  defaultThreshold,
  defaultDate,
  full,
  limit,
  startOpen,
}: {
  t: Messages['flightAlerts'];
  locale: string;
  tripId: string;
  window: { min: string; max: string };
  thresholds: readonly number[];
  defaultThreshold: number;
  defaultDate: string;
  full: boolean;
  limit: number;
  startOpen: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [state, action] = useActionState<AddFlightState, FormData>(addFlightAction, null);
  const [threshold, setThreshold] = useState(String(defaultThreshold));
  const numberRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const f = t.form;

  // A successful add closes the form (it unmounts, so the fields start empty next time).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setOpen(false);
  }
  useEffect(() => {
    if (open && !startOpen) numberRef.current?.focus();
  }, [open, startOpen]);

  if (full)
    return (
      <p className="text-subhead text-secondary-label" data-testid="flight-limit">
        {format(t.limitText, { limit })}
      </p>
    );
  if (!open)
    return (
      <Button variant="tinted" onClick={() => setOpen(true)} data-testid="flight-add-open">
        <Plus aria-hidden className="size-4" />
        {t.add}
      </Button>
    );

  const err = (k: string) => {
    const code = state?.errors?.[k];
    return code ? (t.errors[code as keyof typeof t.errors] ?? t.errors.generic) : null;
  };
  const top =
    state?.error && state.error !== 'invalid'
      ? format(t.errors[state.error as keyof typeof t.errors] ?? t.errors.generic, {
          limit: state.limit ?? limit,
        })
      : null;
  const numErr = err('flightNumber');
  const dateErr = err('date');

  return (
    <form
      action={action}
      className="rounded-group bg-grouped p-4 ring-1 ring-separator"
      aria-labelledby={`${id}-title`}
      data-testid="flight-add-form"
    >
      <h3 id={`${id}-title`} className="text-headline text-label">
        {f.title}
      </h3>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="tripId" value={tripId} />
      <input type="hidden" name="delayThreshold" value={threshold} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-subhead font-medium text-label">
          {f.number}
          <input
            ref={numberRef}
            name="flightNumber"
            required
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder={f.numberPlaceholder}
            aria-invalid={numErr ? true : undefined}
            aria-describedby={`${id}-num`}
            className={`${FIELD} uppercase placeholder:normal-case`}
          />
          <span
            id={`${id}-num`}
            className="mt-1 block text-footnote font-normal text-secondary-label"
          >
            {numErr ? <span className="font-medium text-destructive">{numErr}</span> : f.numberHint}
          </span>
        </label>
        <label className="block text-subhead font-medium text-label">
          {f.date}
          <input
            type="date"
            name="date"
            required
            min={window.min}
            max={window.max}
            defaultValue={defaultDate}
            aria-invalid={dateErr ? true : undefined}
            aria-describedby={`${id}-date`}
            className={FIELD}
          />
          <span
            id={`${id}-date`}
            className="mt-1 block text-footnote font-normal text-secondary-label"
          >
            {dateErr ? <span className="font-medium text-destructive">{dateErr}</span> : f.dateHint}
          </span>
        </label>
      </div>
      <div className="mt-3">
        <span className="block text-subhead font-medium text-label" id={`${id}-thr`}>
          {f.threshold}
        </span>
        <Segmented
          label={f.threshold}
          className="mt-1 w-full max-w-sm [&>button]:px-1.5"
          value={threshold}
          onChange={setThreshold}
          options={thresholds.map((n) => ({
            value: String(n),
            label: format(f.thresholdOption, { minutes: n }),
          }))}
        />
      </div>
      <p aria-live="polite" className="mt-3 text-subhead font-medium text-destructive empty:hidden">
        {top}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Submit t={f} />
        <Button variant="plain" onClick={() => setOpen(false)}>
          {f.cancel}
        </Button>
      </div>
    </form>
  );
}
