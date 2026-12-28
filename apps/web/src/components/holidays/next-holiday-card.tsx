import Link from 'next/link';
import { CalendarHeart, ChevronRight } from 'lucide-react';
import {
  daysUntil,
  holidayDealStatus,
  pickHolidayTrips,
  spanDays,
  upcomingHolidays,
} from '@travelapp/core';
import {
  format,
  formatMoney,
  holidayRange,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { cachedHolidayTrips, holidaysToday, publishedHolidays, visaLeadDays } from '@/lib/holidays';
import { chipLabel } from './holiday-deals';
import { periodName } from './period-parts';

/**
 * Home: the next published rest span as one link. Renders from the cached list only; the
 * "from" total only when the deals are already cached (never calls a provider). Hidden when
 * nothing is published.
 */
export async function NextHolidayCard({
  t,
  locale,
  user,
}: {
  t: Messages;
  locale: Locale;
  user: AppUser | null;
}) {
  const h = t.holidays;
  const today = holidaysToday();
  const list = upcomingHolidays(await publishedHolidays(), today);
  const p = list[0];
  if (!p) return null;
  const ongoing = holidayDealStatus(p, today) === 'ongoing';
  const after = ongoing ? list[1] : undefined;
  const name = periodName(locale, p);
  const range = holidayRange(locale, p.restStart, p.restEnd);
  const left = ongoing ? h.ongoing : plural(locale, h.daysLeft, daysUntil(p, today));
  let from: string | null = null;
  if (user && holidayDealStatus(p, today) === 'ok') {
    const cached = await cachedHolidayTrips(user, p);
    const best = cached
      ? pickHolidayTrips(cached, 'all', { today, defaultLeadDays: visaLeadDays(), limit: 1 })[0]
      : undefined;
    if (cached && best)
      from = format(h.fromTotalVisa, {
        amount: formatMoney(locale, best.totalCents, cached.currency),
        visa: chipLabel(h, best.group),
      });
  }

  return (
    <section aria-label={h.nextHoliday} className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      <Link
        href={`/${locale}/holidays/${p.id}`}
        aria-label={format(h.cardA11y, { name, range, left })}
        className="group flex items-center gap-4 rounded-[var(--radius-card)] bg-white px-5 py-4 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <CalendarHeart aria-hidden className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold tracking-wide text-ink-500 uppercase">
            {h.nextHoliday}
          </span>
          <span className="block font-bold text-balance">{name}</span>
          <span className="block text-sm font-semibold text-ink-700 sm:hidden">{left}</span>
          <span className="block text-sm text-ink-700">
            {range} · {plural(locale, h.spanDays, spanDays(p))}
          </span>
          {from && <span className="block text-sm font-semibold text-brand-700">{from}</span>}
          {!user && !ongoing && (
            <span className="block text-sm text-ink-500">{h.signInPrompt}</span>
          )}
          {after && (
            <span className="block text-sm text-ink-500">
              {format(h.nextAfter, { name: periodName(locale, after) })}
            </span>
          )}
        </span>
        <span className="hidden shrink-0 text-right text-sm font-semibold text-ink-700 sm:block">
          {left}
        </span>
        <ChevronRight
          aria-hidden
          className="size-5 shrink-0 text-ink-500 transition group-hover:translate-x-0.5"
        />
      </Link>
    </section>
  );
}
