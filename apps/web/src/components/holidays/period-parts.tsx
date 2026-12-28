import Link from 'next/link';
import { BellPlus, LogIn, Moon } from 'lucide-react';
import { daysUntil, holidayDealStatus, spanDays, type HolidayDealStatus } from '@travelapp/core';
import type { PublicHolidayPeriod } from '@travelapp/db';
import {
  format,
  holidayName,
  holidayRange,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

type Th = Messages['holidays'];

export const periodName = (locale: Locale, p: PublicHolidayPeriod) => holidayName(locale, p.names);

/** "20–24 mart · 5 istirahət günü · 82 gün qalıb" (or "İndi davam edir"). */
export function periodLine(t: Th, locale: Locale, p: PublicHolidayPeriod, today: string) {
  const status = holidayDealStatus(p, today);
  const parts = [
    holidayRange(locale, p.restStart, p.restEnd),
    plural(locale, t.restDays, spanDays(p)),
    status === 'ongoing' ? t.ongoingNow : plural(locale, t.daysLeft, daysUntil(p, today)),
  ];
  return { text: parts.join(' · '), status };
}

export function LunarTag({ t }: { t: Th }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-0.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-100">
      <Moon aria-hidden className="size-3" />
      {t.lunarTag}
    </span>
  );
}

export function SignInLine({
  t,
  locale,
  next,
  button = false,
}: {
  t: Th;
  locale: Locale;
  next: string;
  button?: boolean;
}) {
  const href = `/${locale}/sign-in?${new URLSearchParams({ next })}`;
  if (!button)
    return (
      <p className="text-sm text-ink-500">
        <Link
          href={href}
          className="inline-flex min-h-11 items-center font-semibold text-brand-600 hover:underline"
        >
          {t.signInPrompt}
        </Link>
      </p>
    );
  return (
    <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] bg-brand-50 p-4 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-medium text-brand-900">{t.signInPrompt}</p>
      <Link
        href={href}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <LogIn aria-hidden className="size-4" />
        {t.signIn}
      </Link>
    </div>
  );
}

/** Lines for spans without deals: short break / beyond the fare horizon. */
export function NoDealsLine({
  t,
  locale,
  status,
  period,
  origin,
}: {
  t: Th;
  locale: Locale;
  status: HolidayDealStatus;
  period: PublicHolidayPeriod;
  origin: string;
}) {
  if (status === 'short') return <p className="text-sm text-ink-500">{t.shortBreak}</p>;
  if (status !== 'beyond') return null;
  const nights = spanDays(period) - 1;
  return (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
      <p className="text-sm text-ink-500">{t.pricesLater}</p>
      <Link
        href={`/${locale}/alerts?${new URLSearchParams({
          origin,
          departFrom: period.restStart,
          departTo: period.restStart,
          nights: String(nights),
        })}#new`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <BellPlus aria-hidden className="size-4" />
        {t.setAlert}
      </Link>
    </div>
  );
}

export const describeSpan = (t: Th, locale: Locale, p: PublicHolidayPeriod) =>
  format(t.calendarDayLine, {
    name: periodName(locale, p),
    range: holidayRange(locale, p.restStart, p.restEnd),
  });
