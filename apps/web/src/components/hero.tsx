import Form from 'next/form';
import { MapPin, Plane, Search, Wallet } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import type { Locale, Messages } from '@travelapp/i18n';
import { AirportField } from '@/components/airport-field';

export function Hero({
  t,
  locale,
  passport,
  origin,
  originLabel,
  currencySymbol,
}: {
  t: Messages;
  locale: Locale;
  passport: { code: string; name: string };
  origin: string;
  /** "Bakı (GYD)" for the origin code. */
  originLabel?: string;
  /** The budget is typed in the user's currency. */
  currencySymbol: string;
}) {
  const flag = flagEmoji(passport.code);
  return (
    <section>
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-4 sm:px-6 sm:pt-16 sm:pb-8">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-title-1 tracking-tight text-balance text-label sm:text-5xl sm:leading-tight">
            {t.hero.title}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-body text-pretty text-secondary-label sm:text-lg">
            {t.hero.subtitle}
          </p>
        </div>

        <Form
          action={`/${locale}/search`}
          aria-label={t.nav.search}
          className="mx-auto mt-6 grid max-w-4xl gap-2 rounded-group bg-surface p-2 shadow-lift ring-1 ring-ink-100 sm:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <Field icon={<MapPin className="size-5" />} label={t.hero.passportLabel}>
            <select
              aria-label={t.hero.passportLabel}
              defaultValue={passport.code}
              className="w-full appearance-none bg-transparent text-base font-semibold outline-none"
            >
              <option value={passport.code}>
                {flag} {passport.name}
              </option>
            </select>
          </Field>
          <Field icon={<Plane className="size-5" />} label={t.hero.fromLabel}>
            <AirportField
              name="origin"
              defaultCode={origin}
              defaultLabel={originLabel}
              required
              ariaLabel={t.hero.fromLabel}
              inputClassName="w-full bg-transparent text-base font-semibold outline-none placeholder:font-normal placeholder:text-ink-500"
            />
          </Field>
          <Field icon={<Wallet className="size-5" />} label={t.hero.budgetLabel}>
            <div className="flex items-center gap-1">
              <span className="font-semibold text-ink-500">{currencySymbol}</span>
              <input
                name="budget"
                type="number"
                inputMode="numeric"
                required
                min={50}
                placeholder={t.hero.budgetPlaceholder}
                className="w-full bg-transparent text-base font-semibold outline-none placeholder:font-normal placeholder:text-ink-500"
              />
            </div>
          </Field>
          <button
            type="submit"
            className="flex h-14 items-center justify-center gap-2 rounded-group bg-brand-600 px-7 text-base font-semibold text-on-fill transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:h-auto"
          >
            <Search aria-hidden className="size-5" />
            {t.hero.cta}
          </button>
        </Form>
      </div>
    </section>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-text items-center gap-3 rounded-group px-4 py-3 transition hover:bg-ink-50 focus-within:bg-ink-50">
      <span className="text-brand-600">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-ink-500">{label}</span>
        {children}
      </span>
    </label>
  );
}
