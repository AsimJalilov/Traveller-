'use client';

import { useActionState } from 'react';
import { BellPlus, Loader2 } from 'lucide-react';
import { DROP_PERCENT_OPTIONS } from '@travelapp/core/alerts';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import { createAlertAction, type AlertFormState } from '@/app/[locale]/alerts/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Button } from '@/components/ui/button';
import { DisclosureSummary } from '@/components/ui/disclosure';

export interface AlertFormValues {
  origin: string;
  destination: string;
  departFrom: string;
  departTo: string;
  nights: string;
  maxPrice: string;
  dropPercent: string;
  notifyRise: boolean;
}

export interface DestinationOption {
  code: string;
  name: string;
  flag: string;
}

const NIGHT_OPTIONS = Array.from({ length: 30 }, (_, i) => i + 1);

export function AlertForm({
  t,
  locale,
  values,
  destinations,
  today,
  reachable,
  profileHref,
  premiumLabel,
  currency,
  optionsLabel,
}: {
  /** "Seçimlər" (common.options). */
  optionsLabel: string;
  t: Messages['alerts'];
  locale: Locale;
  premiumLabel: string;
  values: AlertFormValues;
  destinations: DestinationOption[];
  today: string;
  /** Channels the user has connected. */
  reachable: { email: boolean; telegram: boolean; push: boolean };
  profileHref: string;
  /** The user's display currency: the target price is typed in it. */
  currency: { code: string; symbol: string };
}) {
  const [state, action, pending] = useActionState<AlertFormState, FormData>(createAlertAction, {
    status: 'idle',
  });
  const errors = state.status === 'error' ? state.errors : {};
  const err = (k: keyof typeof errors) => {
    const code = errors[k];
    return code ? (t.errors[code as keyof typeof t.errors] ?? t.errors.generic) : null;
  };
  const f = t.form;

  const optionsError = !!(errors.origin || errors.nights || errors.dropPercent || errors.channels);
  const optionsSummary = [
    values.origin,
    plural(locale, f.nightsCount, Number(values.nights) || 5),
    values.dropPercent ? format(f.dropOption, { percent: values.dropPercent }) : f.dropNone,
  ].join(' · ');

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="grid grid-cols-2 gap-4"
      noValidate
    >
      <input type="hidden" name="locale" value={locale} />
      {state.status === 'error' && state.limit && (
        <p
          role="alert"
          className="col-span-full rounded-control bg-rose-50 px-3 py-2 text-subhead font-medium text-rose-700"
        >
          {t.errors.limit_reached}{' '}
          <a href={`/${locale}/premium`} className="font-semibold underline">
            {premiumLabel}
          </a>
        </p>
      )}

      <Field wide id="a-destination" label={f.destination} error={err('destination')}>
        <select
          id="a-destination"
          name="destination"
          defaultValue={values.destination}
          aria-invalid={!!errors.destination}
          aria-describedby="a-destination-error"
          className="input"
        >
          <option value="" disabled>
            {'—'}
          </option>
          {destinations.map((d) => (
            <option key={d.code} value={d.code}>
              {`${d.flag} ${d.name}`}
            </option>
          ))}
        </select>
      </Field>
      <Field id="a-departFrom" label={f.departFrom} error={err('departFrom')}>
        <input
          id="a-departFrom"
          name="departFrom"
          type="date"
          min={today}
          defaultValue={values.departFrom}
          aria-invalid={!!errors.departFrom}
          aria-describedby="a-departFrom-error"
          className="input"
        />
      </Field>
      <Field id="a-departTo" label={f.departTo} error={err('departTo')}>
        <input
          id="a-departTo"
          name="departTo"
          type="date"
          min={today}
          defaultValue={values.departTo}
          aria-invalid={!!errors.departTo}
          aria-describedby="a-departTo-error"
          className="input"
        />
      </Field>
      <Field
        wide
        id="a-maxPrice"
        label={f.maxPrice}
        hint={`${f.maxPriceHint}. ${format(f.priceIn, { currency: currency.code })}`}
        error={err('maxPrice')}
      >
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-semibold text-ink-500"
          >
            {currency.symbol}
          </span>
          <input
            id="a-maxPrice"
            name="maxPrice"
            type="number"
            inputMode="numeric"
            min={10}
            defaultValue={values.maxPrice}
            aria-invalid={!!errors.maxPrice}
            aria-describedby="a-maxPrice-hint a-maxPrice-error"
            className={`input ${currency.symbol.length > 1 ? 'pl-12' : 'pl-7'}`}
          />
        </div>
      </Field>

      {/* Seçimlər: the rest of the alert, with a summary of the defaults. */}
      <details
        open={optionsError || undefined}
        className="group/disclosure col-span-full overflow-hidden rounded-group bg-ink-50 ring-1 ring-separator"
      >
        <DisclosureSummary title={optionsLabel} subtitle={optionsSummary} />
        <div className="grid grid-cols-2 gap-4 px-4 pt-1 pb-4">
          <Field id="a-origin" label={f.origin} error={err('origin')}>
            <input
              id="a-origin"
              name="origin"
              defaultValue={values.origin}
              maxLength={3}
              autoComplete="off"
              aria-invalid={!!errors.origin}
              aria-describedby="a-origin-error"
              className="input uppercase"
            />
          </Field>
          <Field id="a-nights" label={f.nights} error={err('nights')}>
            <select id="a-nights" name="nights" defaultValue={values.nights} className="input">
              {NIGHT_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {plural(locale, f.nightsCount, n)}
                </option>
              ))}
            </select>
          </Field>
          <Field wide id="a-dropPercent" label={f.dropPercent} error={err('dropPercent')}>
            <select
              id="a-dropPercent"
              name="dropPercent"
              defaultValue={values.dropPercent}
              className="input"
            >
              <option value="">{f.dropNone}</option>
              {DROP_PERCENT_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {format(f.dropOption, { percent: p })}
                </option>
              ))}
            </select>
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-control bg-surface p-3.5 ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-brand-500">
              <input
                type="checkbox"
                name="notifyRise"
                defaultChecked={values.notifyRise}
                className="mt-0.5 size-5 accent-brand-600"
              />
              <span>
                <span className="block text-subhead font-semibold text-label">{f.notifyRise}</span>
                <span className="block text-footnote text-secondary-label">{f.notifyRiseHint}</span>
              </span>
            </label>
          </Field>

          <fieldset
            className="col-span-full"
            aria-describedby={errors.channels ? 'a-channels-error' : undefined}
          >
            <legend className="text-subhead font-medium text-ink-700">{f.channels}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              <Channel
                name={f.channelTelegram}
                value="telegram"
                defaultChecked={reachable.telegram}
                disabled={!reachable.telegram}
                note={reachable.telegram ? null : f.channelConnect}
                href={reachable.telegram ? null : profileHref}
              />
              <Channel
                name={f.channelPush}
                value="push"
                defaultChecked={reachable.push}
                disabled={!reachable.push}
                note={reachable.push ? null : f.channelConnect}
                href={reachable.push ? null : profileHref}
              />
              <Channel
                name={f.channelEmail}
                value="email"
                defaultChecked={reachable.email}
                disabled={!reachable.email}
                note={reachable.email ? null : f.noEmail}
                href={null}
              />
            </div>
            {err('channels') && (
              <p
                id="a-channels-error"
                role="alert"
                className="mt-1.5 text-subhead font-medium text-rose-700"
              >
                {err('channels')}
              </p>
            )}
          </fieldset>
        </div>
      </details>

      <div className="col-span-full">
        <Button type="submit" size="lg" full disabled={pending}>
          {pending ? (
            <Loader2 aria-hidden className="size-5 animate-spin" />
          ) : (
            <BellPlus aria-hidden className="size-5" />
          )}
          {f.submit}
        </Button>
      </div>
    </form>
  );
}

function Channel({
  name,
  value,
  defaultChecked,
  disabled,
  note,
  href,
}: {
  name: string;
  value: string;
  defaultChecked?: boolean;
  disabled?: boolean;
  note: string | null;
  href: string | null;
}) {
  return (
    <label
      className={`flex min-h-11 items-center gap-2.5 rounded-control bg-surface px-3.5 py-1 ring-1 ring-ink-200 transition has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-500 ${disabled ? 'cursor-not-allowed bg-ink-50' : 'cursor-pointer hover:ring-ink-400'}`}
    >
      <input
        type="checkbox"
        name="channels"
        value={value}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="size-4 accent-brand-600 disabled:opacity-50"
      />
      <span className={`text-subhead font-semibold ${disabled ? 'text-secondary-label' : ''}`}>
        {name}
      </span>
      {note &&
        (href ? (
          <a
            href={href}
            className="inline-flex min-h-11 items-center text-footnote font-semibold text-tint underline-offset-2 hover:underline"
          >
            {note}
          </a>
        ) : (
          <span className="text-footnote text-secondary-label">{note}</span>
        ))}
    </label>
  );
}

function Field({
  wide = false,
  id,
  label,
  hint,
  error,
  children,
}: {
  wide?: boolean;
  id: string;
  label: string;
  hint?: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${wide ? 'col-span-2' : ''}`}>
      <label htmlFor={id} className="text-subhead font-medium text-ink-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-subhead font-medium text-rose-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-footnote text-secondary-label">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
