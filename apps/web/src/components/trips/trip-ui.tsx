import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import type { Countdown, VisaType } from '@travelapp/core';
import { format, formatDateRange, plural, type Locale, type Messages } from '@travelapp/i18n';
import { VisaBadge } from '@/components/visa-badge';
import type { SaveTripLabels } from './save-trip-button';

/** "8–10 yan" in the locale's own range format. */
export const tripRange = (locale: Locale, start: string, end: string) =>
  formatDateRange(locale, new Date(`${start}T00:00:00Z`), new Date(`${end}T00:00:00Z`));

/** "12 gün qalıb" / "Bu gün" / "Davam edir" / "Bitib". */
export function countdownText(t: Messages['trips'], locale: Locale, c: Countdown) {
  return c.kind === 'upcoming' ? plural(locale, t.countdown.days, c.days) : t.countdown[c.kind];
}

const PILL: Record<Countdown['kind'], string> = {
  upcoming: 'bg-brand-50 text-brand-700 ring-brand-200',
  today: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  ongoing: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  ended: 'bg-ink-50 text-ink-500 ring-ink-200',
};

export function CountdownPill({
  t,
  locale,
  countdown,
  large = false,
}: {
  t: Messages['trips'];
  locale: Locale;
  countdown: Countdown;
  large?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold ring-1 ring-inset ${PILL[countdown.kind]} ${large ? 'px-4 py-1.5 text-base' : 'px-2.5 py-0.5 text-xs'}`}
    >
      {countdownText(t, locale, countdown)}
    </span>
  );
}

/**
 * Visa warning for any destination that is not visa-free (owner, 25 Dec 2026): badge + one
 * line with the visa type and a link to the visa helper. Never colour alone.
 */
export function TripVisaWarning({
  t,
  type,
  helperHref,
  insuranceHref,
}: {
  t: Messages;
  type: VisaType | null;
  helperHref: string;
  /** "#insurance" when a verified visa insurance requirement exists. */
  insuranceHref?: string;
}) {
  if (type === 'visa_free') return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <AlertTriangle aria-hidden className="size-4 shrink-0" />
      {type && <VisaBadge type={type} label={t.visaType[type]} />}
      <Link
        href={helperHref}
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
      >
        {type ? t.trips.visaLine[type] : t.trips.visaUnknown}
      </Link>
      {insuranceHref && (
        <a
          href={insuranceHref}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
        >
          {t.insurance.seeInsurance}
        </a>
      )}
    </div>
  );
}

/** Limit card: "Pulsuz planda eyni anda 3 qarşıdakı səfər ola bilər." + Premium / My trips. */
export function TripLimitCard({
  t,
  locale,
  n,
  premium,
}: {
  t: Messages['trips'];
  locale: Locale;
  n: number;
  premium: boolean;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200"
    >
      <p className="font-medium">
        {format(premium ? t.limitReachedPremium : t.limitReached, { n })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!premium && (
          <Link
            href={`/${locale}/premium`}
            className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 font-semibold text-on-fill hover:bg-brand-700"
          >
            {t.seePremium}
          </Link>
        )}
        <Link
          href={`/${locale}/trips`}
          className="inline-flex min-h-11 items-center rounded-xl bg-surface px-4 font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
        >
          {t.seeTrips}
        </Link>
      </div>
    </div>
  );
}

/** Labels for `SaveTripButton` (server side; `save` can be overridden, e.g. the calculator). */
export function saveTripLabels(t: Messages, save = t.trips.save): SaveTripLabels {
  const x = t.trips;
  return {
    save,
    saved: x.saved,
    signInToSave: x.signInToSave,
    saveError: x.saveError,
    limitReached: x.limitReached,
    limitReachedPremium: x.limitReachedPremium,
    seePremium: x.seePremium,
    seeTrips: x.seeTrips,
  };
}
