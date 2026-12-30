import Link from 'next/link';
import { AlertTriangle, ArrowRight, Info, SearchX } from 'lucide-react';
import { flagEmoji, REQUEST_LIMITS } from '@travelapp/core';
import {
  format,
  formatDate,
  formatDateRange,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import { saveTripLabels } from '@/components/trips/trip-ui';
import { getPrisma, tripRepo } from '@travelapp/db';
import { TripCard, type TripCountry } from '@/components/search/trip-card';
import { VisaBadge } from '@/components/visa-badge';
import { WeekendTabs } from '@/components/weekend-tabs';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import {
  loadWeekendSection,
  weekendOrigin,
  weekendSearchHref,
  type WeekendUser,
} from '@/lib/search/weekend';
import type { Destination } from '@/lib/visa';

/** Anchor id; the wrapper in the home page carries it (outside the Suspense boundary). */
export const WEEKEND_ANCHOR = 'weekend';

/** "1–3 yan", "Jan 1 – 3", "30 Jan – 1 Feb" (the locale's own range format). */
export function weekendRange(locale: Locale, departDate: string, returnDate: string): string {
  return formatDateRange(
    locale,
    new Date(`${departDate}T00:00:00Z`),
    new Date(`${returnDate}T00:00:00Z`),
  );
}

/** Phone chip label: { days: "30–1", month: "yan–fev" }. */
export function weekendShortRange(locale: Locale, departDate: string, returnDate: string) {
  const a = new Date(`${departDate}T00:00:00Z`);
  const b = new Date(`${returnDate}T00:00:00Z`);
  const ma = formatDate(locale, a, { month: 'short' });
  const mb = formatDate(locale, b, { month: 'short' });
  return {
    days: `${a.getUTCDate()}–${b.getUTCDate()}`,
    month: ma === mb ? ma : `${ma}–${mb}`,
  };
}

function Shell({
  t,
  origin,
  children,
}: {
  t: Messages;
  origin: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="weekend-title"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <h2 id="weekend-title" className="text-title-2 text-label">
        {t.weekend.title}
      </h2>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="text-ink-500">{format(t.weekend.subtitle, { origin })}</p>
        <VisaBadge type="visa_free" label={t.weekend.visaFreeOnly} />
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function SeeMore({
  href,
  label,
  button = false,
}: {
  href: string;
  label: string;
  button?: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        button
          ? 'inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600'
          : 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600'
      }
    >
      {label}
      <ArrowRight aria-hidden className="size-4" />
    </Link>
  );
}

function EmptyCard({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-ink-100 px-6 py-10 text-center">
      <SearchX aria-hidden className="size-8 text-ink-500" />
      <p className="max-w-md text-ink-500">{text}</p>
      {children}
    </div>
  );
}

function ErrorLine({ text, retry }: { text: string; retry: string }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        {text}
      </p>
      <RetryButton label={retry} />
    </div>
  );
}

/** Weekend trips for a signed-in user. Render inside `Suspense` with `WeekendTripsSkeleton`. */
export async function WeekendTrips({
  t,
  locale,
  user,
  userId,
  destinations,
}: {
  t: Messages;
  locale: Locale;
  user: WeekendUser;
  /** Signed-in user's id: "Save trip" shows "In My trips" for trips already saved. */
  userId?: string;
  destinations: Destination[] | null;
}) {
  const origin = weekendOrigin(user);
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp()))) {
    return (
      <Shell t={t} origin={origin}>
        <ErrorLine text={t.weekend.rateLimited} retry={t.weekend.retry} />
      </Shell>
    );
  }
  const data = await loadWeekendSection(user);
  if (data.kind !== 'ok') {
    return (
      <Shell t={t} origin={origin}>
        <ErrorLine text={t.weekend.error} retry={t.weekend.retry} />
      </Shell>
    );
  }
  const { trips } = data;
  const saved = userId
    ? await tripRepo
        .savedTripKeys(getPrisma(), userId, new Date().toISOString().slice(0, 10))
        .catch(() => new Map<string, string>())
    : new Map<string, string>();
  const labels = saveTripLabels(t, t.weekend.saveTrip);
  const byCode = new Map((destinations ?? []).map((d) => [d.code, d]));
  const countryOf = (code: string): TripCountry => {
    const d = byCode.get(code);
    return {
      name: d?.name ?? regionName(locale, code),
      flag: d?.flag ?? flagEmoji(code),
      slug: d?.slug ?? null,
      stale: false,
    };
  };
  const first = trips.weekends[0];
  const mock = trips.isMock && (
    <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      {t.search.results.mockNotice}
    </p>
  );

  if (!first || trips.weekends.every((w) => w.options.length === 0)) {
    return (
      <Shell t={t} origin={trips.origin}>
        <EmptyCard text={t.weekend.emptyAll}>
          {first && (
            <SeeMore
              href={weekendSearchHref(locale, trips.origin, first)}
              label={t.weekend.seeMore}
              button
            />
          )}
        </EmptyCard>
        {mock}
      </Shell>
    );
  }

  return (
    <Shell t={t} origin={trips.origin}>
      <WeekendTabs
        label={t.weekend.weekends}
        tabs={trips.weekends.map((w) => ({
          id: w.departDate,
          label: weekendRange(locale, w.departDate, w.returnDate),
          short: weekendShortRange(locale, w.departDate, w.returnDate),
        }))}
        panels={trips.weekends.map((w) => {
          const href = weekendSearchHref(locale, trips.origin, w);
          if (w.options.length === 0)
            return (
              <EmptyCard key={w.departDate} text={t.weekend.empty}>
                <SeeMore href={href} label={t.weekend.seeMore} button />
              </EmptyCard>
            );
          return (
            <div key={w.departDate}>
              {/* Phones: one swipe row (cards peek in from the right), grid from lg. */}
              <div className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pt-2 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-4 lg:overflow-visible lg:px-0 lg:pt-0">
                {w.options.map((o) => (
                  <div
                    key={o.destinationCode}
                    className="flex w-[85%] max-w-sm shrink-0 snap-start scroll-ml-4 flex-col sm:w-[45%] lg:w-auto lg:max-w-none"
                  >
                    <TripCard
                      key={o.destinationCode}
                      t={t}
                      locale={locale}
                      option={o}
                      country={countryOf(o.destinationCode)}
                      travelers={1}
                      budgetCents={0}
                      currency={trips.currency}
                      origin={trips.origin}
                      compact
                      save={
                        userId
                          ? {
                              labels,
                              signedIn: true,
                              savedId:
                                saved.get(
                                  tripRepo.tripKey(o.destinationCode, o.departDate, o.returnDate),
                                ) ?? null,
                              returnPath: '#weekend',
                            }
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <SeeMore href={href} label={t.weekend.seeMore} />
              </div>
            </div>
          );
        })}
      />
      {mock}
    </Shell>
  );
}

/** Same heights as the loaded section so nothing jumps when it streams in. */
export function WeekendTripsSkeleton({ t, origin }: { t: Messages; origin: string }) {
  return (
    <Shell t={t} origin={origin}>
      <div aria-busy="true" aria-live="polite">
        <div className="grid grid-cols-4 gap-1.5 py-1 sm:flex sm:gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-11 animate-pulse rounded-full bg-ink-100 sm:w-24" />
          ))}
        </div>
        <div className="mt-4 flex gap-3 overflow-hidden lg:grid lg:grid-cols-3 lg:gap-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className="h-56 w-[85%] shrink-0 animate-pulse rounded-[var(--radius-card)] bg-ink-100 sm:w-[45%] lg:w-auto"
            />
          ))}
        </div>
      </div>
    </Shell>
  );
}
