import Form from 'next/form';
import { MapPin, Plane, Search, Wallet } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import type { Locale, Messages } from '@travelapp/i18n';

export function Hero({
  t,
  locale,
  stats,
  passport,
  origin,
  currencySymbol,
}: {
  t: Messages;
  locale: Locale;
  stats: { visaFree: number; onArrival: number; easy: number };
  passport: { code: string; name: string };
  origin: string;
  /** The budget is typed in the user's currency. */
  currencySymbol: string;
}) {
  const flag = flagEmoji(passport.code);
  return (
    <section className="relative overflow-hidden">
      {/* soft gradient backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-brand-100 via-sky-50 to-amber-50 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          {passport.code === 'AZ' && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-sm font-medium text-ink-700 shadow-soft ring-1 ring-ink-100">
              <span aria-hidden>{flagEmoji('AZ')}</span> {t.hero.badge}
            </span>
          )}
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-balance sm:text-6xl">
            {t.hero.title}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-ink-500">
            {t.hero.subtitle}
          </p>
        </div>

        <Form
          action={`/${locale}/search`}
          aria-label={t.nav.search}
          className="mx-auto mt-10 grid max-w-4xl gap-2 rounded-[1.75rem] bg-white p-2 shadow-lift ring-1 ring-ink-100 sm:grid-cols-[1fr_1fr_1fr_auto]"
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
            <input
              name="origin"
              defaultValue={origin}
              required
              maxLength={3}
              pattern="[A-Za-z]{3}"
              autoComplete="off"
              className="w-full bg-transparent text-base font-semibold uppercase outline-none"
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
            className="flex h-14 items-center justify-center gap-2 rounded-[1.25rem] bg-brand-600 px-7 text-base font-semibold text-white transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:h-auto"
          >
            <Search aria-hidden className="size-5" />
            {t.hero.cta}
          </button>
        </Form>

        <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-3 gap-4 text-center">
          <Stat value={stats.visaFree} label={t.stats.visaFree} />
          <Stat value={stats.onArrival} label={t.stats.onArrival} />
          <Stat value={stats.easy} label={t.stats.evisa} />
        </dl>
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
    <label className="flex cursor-text items-center gap-3 rounded-[1.25rem] px-4 py-3 transition hover:bg-ink-50 focus-within:bg-ink-50">
      <span className="text-brand-600">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-ink-500">{label}</span>
        {children}
      </span>
    </label>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="text-3xl font-extrabold tracking-tight text-ink-900">{value}</dd>
      <dd className="mt-1 text-sm text-ink-500">{label}</dd>
    </div>
  );
}
