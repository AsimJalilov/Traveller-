'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { TravelStyle, VisaType } from '@travelapp/core';
import { format, type Locale, type Messages } from '@travelapp/i18n';
import type { TripFormState } from '@/app/[locale]/trips/actions';
import { Stepper } from '@/components/stepper';
import { VisaBadge } from '@/components/visa-badge';
import { TripLimitCard } from './trip-ui';
import {
  TripAirportFields,
  type TripAirportOptions,
} from '@/components/airports/trip-airport-fields';
import { AirportField } from '@/components/airport-field';

export interface TripFormDestination {
  code: string;
  name: string;
  flag: string;
  slug: string;
  type: VisaType;
}

export interface TripFormValues {
  id?: string;
  destinationCode: string;
  startDate: string;
  endDate: string;
  originAirport: string;
  travelers: number;
  style: TravelStyle;
  arrivalAirport?: string | null;
  transitAirports?: string[];
}

/** New / edit trip form. A visa warning appears once a non-visa-free country is picked. */
export function TripForm({
  locale,
  t,
  visaType,
  calc,
  action,
  destinations,
  values,
  today,
  maxTravelers,
  styles,
  cancelHref,
  submitLabel,
  airports,
  airportT,
}: {
  locale: Locale;
  t: Messages['trips'];
  visaType: Messages['visaType'];
  calc: Messages['calculator'];
  action: (prev: TripFormState, form: FormData) => Promise<TripFormState>;
  destinations: TripFormDestination[];
  values: TripFormValues;
  /** Earliest start date on create (null on edit: a past start may be kept). */
  today: string | null;
  maxTravelers: number;
  styles: readonly TravelStyle[];
  cancelHref: string;
  submitLabel: string;
  /** Published airports for the optional "Hava limanları" fieldset (hidden when none). */
  airports?: TripAirportOptions;
  airportT?: Messages['airportGuide'];
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [destination, setDestination] = useState(values.destinationCode);
  const [start, setStart] = useState(values.startDate);
  const [travelers, setTravelers] = useState(values.travelers);
  const [style, setStyle] = useState<TravelStyle>(values.style);
  const f = t.form;
  const alertRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // After a refused submit, move focus (and the view) to what needs attention.
  useEffect(() => {
    if (!state) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target: HTMLElement | null =
      state.limit || state.errors?._form
        ? alertRef.current
        : (formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? null);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
  }, [state]);
  const err = (k: string) => {
    const code = state?.errors?.[k];
    return code ? ((f.errors as Record<string, string>)[code] ?? f.errors.invalid) : null;
  };
  const picked = destinations.find((d) => d.code === destination);
  const styleName: Record<TravelStyle, string> = {
    budget: calc.styleBudget,
    standard: calc.styleStandard,
    comfort: calc.styleComfort,
  };
  const field = (id: string, label: string, error: string | null, input: React.ReactNode) => (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-700">
        {label}
      </label>
      {input}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-5 rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="travelers" value={travelers} />
      <input type="hidden" name="style" value={style} />

      <div ref={alertRef} tabIndex={-1} className="space-y-3 outline-none empty:hidden">
        {state?.limit && (
          <TripLimitCard t={t} locale={locale} n={state.limit.n} premium={state.limit.premium} />
        )}
        {state?.errors?._form && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            {err('_form')}
          </p>
        )}
      </div>

      {field(
        'trip-destination',
        f.destination,
        err('destinationCode'),
        <select
          id="trip-destination"
          name="destinationCode"
          required
          className="input mt-1.5"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          aria-invalid={!!err('destinationCode')}
        >
          <option value="">{f.chooseDestination}</option>
          {destinations.map((d) => (
            <option key={d.code} value={d.code}>
              {`${d.flag} ${d.name}`}
            </option>
          ))}
        </select>,
      )}
      {picked && (
        <div className="-mt-2">
          {picked.type === 'visa_free' ? (
            <VisaBadge type="visa_free" label={visaType.visa_free} />
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle aria-hidden className="size-4 shrink-0" />
              <VisaBadge type={picked.type} label={visaType[picked.type]} />
              <Link
                href={`/${locale}/visa/${picked.slug}`}
                className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
              >
                {t.visaLine[picked.type]}
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          'trip-start',
          f.startDate,
          err('startDate'),
          <input
            id="trip-start"
            name="startDate"
            type="date"
            required
            min={today ?? undefined}
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="input mt-1.5"
            aria-invalid={!!err('startDate')}
          />,
        )}
        {field(
          'trip-end',
          f.endDate,
          err('endDate'),
          <input
            id="trip-end"
            name="endDate"
            type="date"
            required
            min={start || today || undefined}
            defaultValue={values.endDate}
            className="input mt-1.5"
            aria-invalid={!!err('endDate')}
          />,
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          'trip-origin',
          f.origin,
          err('originAirport'),
          <>
            <div className="mt-1.5">
              <AirportField
                id="trip-origin"
                name="originAirport"
                required
                defaultCode={values.originAirport}
                inputClassName="input"
                ariaDescribedBy="trip-origin-hint"
                ariaInvalid={!!err('originAirport')}
              />
            </div>
            <p id="trip-origin-hint" className="mt-1.5 text-sm text-ink-500">
              {f.originHint}
            </p>
          </>,
        )}
        <Stepper
          label={f.travelers}
          value={travelers}
          min={1}
          max={maxTravelers}
          onChange={setTravelers}
          decreaseLabel={format(calc.decrease, { label: f.travelers })}
          increaseLabel={format(calc.increase, { label: f.travelers })}
        />
      </div>

      <fieldset>
        <legend className="block text-sm font-semibold text-ink-700">{f.style}</legend>
        <div role="radiogroup" aria-label={f.style} className="mt-1.5 grid grid-cols-3 gap-1.5">
          {styles.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === style}
              onClick={() => setStyle(s)}
              className={`min-h-11 min-w-0 truncate rounded-full px-2 text-sm font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                s === style
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-200 hover:bg-brand-50'
              }`}
            >
              {styleName[s]}
            </button>
          ))}
        </div>
      </fieldset>

      {airports && airportT && (
        <TripAirportFields
          t={airportT}
          options={airports}
          destination={destination}
          origin={values.originAirport}
          initial={{
            arrivalAirport: values.arrivalAirport ?? null,
            transitAirports: values.transitAirports ?? [],
          }}
          error={err('transitAirports') ?? err('arrivalAirport')}
        />
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
        >
          {f.cancel}
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-70"
        >
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
