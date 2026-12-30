import Form from 'next/form';
import {
  CalendarDays,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react';
import { MAX_FLEX_DAYS, MAX_TRAVELERS } from '@travelapp/core';
import { plural, type Locale, type Messages } from '@travelapp/i18n';
import { VISA_FILTERS } from '@/lib/visa';
import { buttonClass } from '@/components/ui/button';
import { DisclosureSummary } from '@/components/ui/disclosure';

export interface SearchFormValues {
  origin: string;
  departDate: string;
  returnDate: string;
  flexDays: string;
  budget: string;
  travelers: string;
  visa: string;
}

export function SearchForm({
  t,
  locale,
  values,
  errors,
  today,
  currencySymbol,
}: {
  t: Messages;
  locale: Locale;
  values: SearchFormValues;
  errors: Partial<Record<keyof SearchFormValues, string>>;
  today: string;
  /** Symbol of the user's currency: the budget is typed in it. */
  currencySymbol: string;
}) {
  const f = t.search.form;
  const err = (k: keyof SearchFormValues) => {
    const code = errors[k];
    return code
      ? (t.search.errors[code as keyof Messages['search']['errors']] ?? t.search.errors.generic)
      : null;
  };
  // Open "Seçimlər" when one of its fields has an error, so the message is seen.
  const optionsOpen = !!(errors.flexDays || errors.travelers || errors.visa);
  const flexNumber = Number(values.flexDays);
  const optionsSummary = [
    plural(locale, f.travelersCount, Math.max(1, Number(values.travelers) || 1)),
    flexNumber > 0 ? plural(locale, f.flexDays, flexNumber) : f.flexExact,
    (VISA_FILTERS as readonly string[]).includes(values.visa)
      ? t.map.filters[values.visa as (typeof VISA_FILTERS)[number]]
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Form
      action={`/${locale}/search`}
      aria-label={t.nav.search}
      className="grid grid-cols-2 gap-3 rounded-group bg-surface p-4 ring-1 ring-separator sm:p-5 lg:grid-cols-4"
    >
      <Field
        wide
        id="origin"
        icon={<MapPin className="size-4" />}
        label={f.origin}
        hint={f.originHint}
        error={err('origin')}
      >
        <input
          id="origin"
          name="origin"
          required
          defaultValue={values.origin}
          maxLength={3}
          autoComplete="off"
          pattern="[A-Za-z]{3}"
          aria-invalid={!!errors.origin}
          aria-describedby="origin-hint origin-error"
          className="input uppercase"
        />
      </Field>
      <Field
        id="departDate"
        icon={<CalendarDays className="size-4" />}
        label={f.depart}
        error={err('departDate')}
      >
        <input
          id="departDate"
          name="departDate"
          type="date"
          required
          min={today}
          defaultValue={values.departDate}
          aria-invalid={!!errors.departDate}
          aria-describedby="departDate-error"
          className="input"
        />
      </Field>
      <Field
        id="returnDate"
        icon={<CalendarDays className="size-4" />}
        label={f.return}
        error={err('returnDate')}
      >
        <input
          id="returnDate"
          name="returnDate"
          type="date"
          required
          min={today}
          defaultValue={values.returnDate}
          aria-invalid={!!errors.returnDate}
          aria-describedby="returnDate-error"
          className="input"
        />
      </Field>
      <Field
        wide
        id="budget"
        icon={<Wallet className="size-4" />}
        label={f.budget}
        hint={f.budgetHint}
        error={err('budget')}
      >
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-semibold text-ink-500"
          >
            {currencySymbol}
          </span>
          <input
            id="budget"
            name="budget"
            type="number"
            inputMode="numeric"
            required
            min={50}
            step={1}
            defaultValue={values.budget}
            placeholder={t.hero.budgetPlaceholder}
            aria-invalid={!!errors.budget}
            aria-describedby="budget-hint budget-error"
            className="input pl-7"
          />
        </div>
      </Field>
      {/* Progressive disclosure: the 3 fields that answer the question stay open; the rest
          sits behind "Seçimlər" with the values in use on the summary line. */}
      <details
        open={optionsOpen}
        className="group/disclosure col-span-2 overflow-hidden rounded-control ring-1 ring-separator lg:col-span-3"
      >
        <DisclosureSummary
          icon={<SlidersHorizontal className="size-[1.125rem]" />}
          title={t.common.options}
          subtitle={optionsSummary}
        />
        <div className="grid grid-cols-2 gap-3 px-4 pt-1 pb-4 lg:grid-cols-3">
          <Field
            id="flexDays"
            icon={<CalendarDays className="size-4" />}
            label={f.flex}
            error={err('flexDays')}
          >
            <select id="flexDays" name="flexDays" defaultValue={values.flexDays} className="input">
              <option value="0">{f.flexExact}</option>
              {[1, 2, 3, 5, MAX_FLEX_DAYS].map((n) => (
                <option key={n} value={n}>
                  {plural(locale, f.flexDays, n)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="travelers"
            icon={<Users className="size-4" />}
            label={f.travelers}
            error={err('travelers')}
          >
            <select
              id="travelers"
              name="travelers"
              defaultValue={values.travelers}
              className="input"
            >
              {Array.from({ length: MAX_TRAVELERS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {plural(locale, f.travelersCount, n)}
                </option>
              ))}
            </select>
          </Field>
          <Field
            wide
            id="visa"
            icon={<ShieldCheck className="size-4" />}
            label={f.visa}
            error={err('visa')}
          >
            <select id="visa" name="visa" defaultValue={values.visa} className="input">
              {VISA_FILTERS.map((v) => (
                <option key={v} value={v}>
                  {t.map.filters[v]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </details>
      <div className="col-span-2 flex items-start lg:col-span-1">
        <button
          type="submit"
          className={buttonClass({ variant: 'filled', size: 'lg', full: true })}
        >
          <Search aria-hidden className="size-5" />
          {f.submit}
        </button>
      </div>
    </Form>
  );
}

function Field({
  wide = false,
  id,
  icon,
  label,
  hint,
  error,
  children,
}: {
  wide?: boolean;
  id: string;
  icon: React.ReactNode;
  label: string;
  hint?: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${wide ? 'col-span-2 sm:col-span-1' : ''}`}>
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium text-ink-700">
        <span aria-hidden className="text-brand-600">
          {icon}
        </span>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
