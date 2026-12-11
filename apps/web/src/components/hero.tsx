import { MapPin, Plane, Wallet } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import type { Messages } from '@travelapp/i18n';

export function Hero({
  t,
  stats,
  passport,
  origin,
}: {
  t: Messages;
  stats: { visaFree: number; easy: number };
  passport: { code: string; name: string };
  origin: string;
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

        {/* Search card — wired up in Phase 3 */}
        <form
          aria-label={t.nav.search}
          className="mx-auto mt-10 grid max-w-4xl gap-2 rounded-[1.75rem] bg-white p-2 shadow-lift ring-1 ring-ink-100 sm:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <Field icon={<MapPin className="size-5" />} label={t.hero.passportLabel}>
            <select
              name="passport"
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
              maxLength={3}
              className="w-full bg-transparent text-base font-semibold uppercase outline-none"
            />
          </Field>
          <Field icon={<Wallet className="size-5" />} label={t.hero.budgetLabel}>
            <div className="flex items-center gap-1">
              <span className="font-semibold text-ink-400">$</span>
              <input
                name="budget"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder={t.hero.budgetPlaceholder}
                className="w-full bg-transparent text-base font-semibold outline-none placeholder:font-normal placeholder:text-ink-400"
              />
            </div>
          </Field>
          <button
            type="button"
            disabled
            className="flex h-14 items-center justify-center gap-2 rounded-[1.25rem] bg-brand-600 px-7 text-base font-semibold text-white transition enabled:hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-80 sm:h-auto"
          >
            {t.hero.cta}
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">
              {t.hero.ctaSoon}
            </span>
          </button>
        </form>

        <dl className="mx-auto mt-10 grid max-w-2xl grid-cols-3 gap-4 text-center">
          <Stat value={stats.visaFree} label={t.stats.visaFree} />
          <Stat value={stats.easy} label={t.stats.evisa} />
          <Stat value="100%" label={t.stats.verified} />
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
