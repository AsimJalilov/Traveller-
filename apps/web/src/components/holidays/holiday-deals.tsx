import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BellPlus,
  CalendarCheck,
  CalendarDays,
  CalendarX,
  FileText,
  Info,
  SearchX,
} from 'lucide-react';
import {
  HOLIDAY_TRIPS_PER_GROUP,
  HOLIDAY_VISA_FILTERS,
  REQUEST_LIMITS,
  fareCalendarPath,
  flagEmoji,
  pickHolidayTrips,
  searchFilterForChip,
  type HolidayTrip,
  type HolidayVisaFilter,
} from '@travelapp/core';
import { getPrisma, tripRepo, type PublicHolidayPeriod } from '@travelapp/db';
import {
  format,
  holidayRange,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';
import { TripPassportChip } from '@/components/passport/passport-ui';
import { TripCard, type TripCountry } from '@/components/search/trip-card';
import { saveTripLabels } from '@/components/trips/trip-ui';
import type { AppUser } from '@/lib/auth/session';
import {
  getHolidayTrips,
  holidaySearchHref,
  holidaysToday,
  visaLeadDays,
  type HolidayTripsView,
} from '@/lib/holidays';
import { viewerPassportCheck } from '@/lib/passport';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import type { Destination } from '@/lib/visa';
import { HolidayVisaChips, type VisaChip } from './visa-chips';

type Th = Messages['holidays'];

export function chipLabel(t: Th, f: HolidayVisaFilter) {
  return f === 'all'
    ? t.visaAll
    : f === 'free'
      ? t.visaFree
      : f === 'easy'
        ? t.visaEasy
        : t.visaRequired;
}

/** Visa note under the card badges: nothing (visa-free), a soft line, or the strong warning. */
export function HolidayVisaNote({
  t,
  locale,
  trip,
  slug,
}: {
  t: Th;
  locale: Locale;
  trip: HolidayTrip;
  slug: string | null;
}) {
  if (trip.group === 'free') return null;
  const guide = slug ? `/${locale}/visa/${slug}` : null;
  const linkCls =
    'inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600';
  if (trip.group === 'easy')
    return (
      <div className="flex flex-wrap items-center gap-x-2 text-sm text-ink-700">
        <p className="flex items-start gap-1.5">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t.easyNote}
        </p>
        {guide && (
          <Link href={guide} className={linkCls}>
            {t.visaGuideShort}
          </Link>
        )}
      </div>
    );
  const lead = trip.lead;
  const headingId = `visa-warn-${trip.destinationCode}-${trip.departDate}`;
  return (
    <div
      role="note"
      aria-labelledby={headingId}
      className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-900 ring-1 ring-rose-200"
    >
      <p id={headingId} className="flex items-start gap-2 font-bold">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t.requiredWarning}
      </p>
      {lead && (
        <p className="mt-1.5 flex items-start gap-2">
          {lead.ok ? (
            <CalendarCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CalendarX aria-hidden className="mt-0.5 size-4 shrink-0" />
          )}
          <span>
            {lead.ok ? (
              lead.basis === 'rule' ? (
                format(t.leadOkRule, {
                  days: lead.daysLeft,
                  processing: lead.typicalProcessingDays ?? 0,
                })
              ) : (
                format(t.leadOkDefault, { days: lead.daysLeft })
              )
            ) : (
              <>
                <strong>{format(t.leadTight, { days: lead.daysLeft })}</strong>
                {lead.basis === 'rule' &&
                  ` (${format(t.leadTightRule, { processing: lead.typicalProcessingDays ?? 0 })})`}
              </>
            )}
          </span>
        </p>
      )}
      {guide && (
        <Link
          href={guide}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-3.5 font-semibold text-rose-900 ring-1 ring-rose-300 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
        >
          <FileText aria-hidden className="size-4" />
          {t.visaGuideLink}
        </Link>
      )}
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

const moreCls =
  'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600';

export type DealsMode = 'detail' | 'featured' | 'compact';

/**
 * Deals of one eligible period for a signed-in user. `detail`: chips + up to 6 for "Hamısı";
 * `featured` (first eligible period on the list): chips, 3 each; `compact`: "Hamısı" top 3 only.
 * Render inside `Suspense` with `HolidayDealsSkeleton`.
 */
export async function HolidayDeals({
  t,
  locale,
  user,
  period,
  destinations,
  mode,
  initialVisa = 'all',
  returnPath,
  allowed,
}: {
  t: Messages;
  locale: Locale;
  user: AppUser;
  period: PublicHolidayPeriod;
  destinations: Destination[] | null;
  mode: DealsMode;
  initialVisa?: HolidayVisaFilter;
  returnPath: string;
  /** Request-limit result checked once for the page (list); checked here when omitted. */
  allowed?: boolean;
}) {
  const h = t.holidays;
  const ok = allowed ?? (await withinLimit(REQUEST_LIMITS.search, await clientIp()));
  if (!ok) return <ErrorLine text={h.rateLimited} retry={h.retry} />;
  const trips = await getHolidayTrips(user, period);
  if (!trips) return <ErrorLine text={h.error} retry={h.retry} />;
  return (
    <HolidayDealsView
      t={t}
      locale={locale}
      user={user}
      period={period}
      trips={trips}
      destinations={destinations}
      mode={mode}
      initialVisa={initialVisa}
      returnPath={returnPath}
    />
  );
}

async function HolidayDealsView({
  t,
  locale,
  user,
  period,
  trips,
  destinations,
  mode,
  initialVisa,
  returnPath,
}: {
  t: Messages;
  locale: Locale;
  user: AppUser;
  period: PublicHolidayPeriod;
  trips: HolidayTripsView;
  destinations: Destination[] | null;
  mode: DealsMode;
  initialVisa: HolidayVisaFilter;
  returnPath: string;
}) {
  const h = t.holidays;
  const today = holidaysToday();
  const defaultLeadDays = visaLeadDays();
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
  const [saved, pv] = await Promise.all([
    tripRepo.savedTripKeys(getPrisma(), user.id, today).catch(() => new Map<string, string>()),
    viewerPassportCheck(user),
  ]);
  const labels = saveTripLabels(t, t.weekend.saveTrip);
  const range = holidayRange(locale, period.restStart, period.restEnd);
  const total = trips.counts.free + trips.counts.easy + trips.counts.required;
  const limitFor = (f: HolidayVisaFilter) =>
    mode === 'detail' && f === 'all' ? undefined : HOLIDAY_TRIPS_PER_GROUP;

  const mock = trips.isMock && (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      {h.mockNotice}
    </p>
  );

  const cards = (list: HolidayTrip[]) => (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {list.map((o, i) => {
        const country = countryOf(o.destinationCode);
        return (
          <TripCard
            key={o.destinationCode}
            t={t}
            locale={locale}
            option={o}
            country={country}
            travelers={1}
            budgetCents={0}
            currency={trips.currency}
            rank={i + 1}
            origin={trips.origin}
            compact
            headingLevel="h4"
            visaNote={<HolidayVisaNote t={h} locale={locale} trip={o} slug={country.slug} />}
            badges={
              <TripPassportChip
                tp={t.passportValidity}
                locale={locale}
                check={pv.tripCheck({
                  destinationCode: o.destinationCode,
                  startDate: o.departDate,
                  endDate: o.returnDate,
                })}
                expiresOn={pv.expiresOn}
              />
            }
            actions={
              <Link
                href={`/${locale}/alerts?${new URLSearchParams({
                  origin: trips.origin,
                  destination: o.destinationCode,
                  departFrom: o.departDate,
                  departTo: o.departDate,
                  nights: String(o.nights),
                  maxPrice: String(
                    Math.max(10, Math.floor((o.flight.pricePerPersonCents * 0.9) / 100)),
                  ),
                })}#new`}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                <BellPlus aria-hidden className="size-4" />
                {t.alerts.trackPrice}
              </Link>
            }
            save={{
              labels,
              signedIn: true,
              savedId:
                saved.get(tripRepo.tripKey(o.destinationCode, o.departDate, o.returnDate)) ?? null,
              returnPath,
            }}
          />
        );
      })}
    </div>
  );

  const more = (f: HolidayVisaFilter, first: HolidayTrip | undefined) => (
    <div className="mt-3 flex flex-wrap gap-x-5">
      <Link
        href={holidaySearchHref(locale, trips.origin, period, searchFilterForChip(f))}
        className={moreCls}
      >
        {h.seeMore}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
      {first && (
        <Link
          href={fareCalendarPath(locale, {
            origin: trips.origin,
            destination: first.airport,
            month: period.restStart.slice(0, 7),
            nights: first.nights,
          })}
          className={moreCls}
        >
          <CalendarDays aria-hidden className="size-4" />
          {h.openCalendar}
        </Link>
      )}
    </div>
  );

  const head = (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-ink-700">
        {format(h.dealsTitle, { origin: trips.origin, range })}
      </p>
      {mock}
    </div>
  );

  if (total === 0)
    return (
      <div className="space-y-3">
        {head}
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-ink-100 px-6 py-8 text-center">
          <SearchX aria-hidden className="size-7 text-ink-500" />
          <p className="text-ink-500">{h.dealsEmpty}</p>
          <Link
            href={holidaySearchHref(locale, trips.origin, period, 'all')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {h.seeMore}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    );

  if (mode === 'compact') {
    const list = pickHolidayTrips(trips, 'all', { today, defaultLeadDays, limit: 3 });
    return (
      <div>
        {head}
        {cards(list)}
        {more('all', list[0])}
      </div>
    );
  }

  const picks = HOLIDAY_VISA_FILTERS.map((f) =>
    pickHolidayTrips(trips, f, { today, defaultLeadDays, limit: limitFor(f) }),
  );
  const chips: VisaChip[] = HOLIDAY_VISA_FILTERS.map((f, i) => {
    const count = f === 'all' ? null : trips.counts[f];
    return {
      id: f,
      label:
        count === null ? chipLabel(h, f) : format(h.visaCount, { label: chipLabel(h, f), count }),
      announce: plural(locale, h.showingCount, picks[i]?.length ?? 0),
    };
  });
  return (
    <div>
      {head}
      <p className="mt-3 text-sm text-ink-500">{h.sortedByTotal}</p>
      <div className="mt-2">
        <HolidayVisaChips
          label={h.visaFilterLabel}
          chips={chips}
          initial={initialVisa}
          syncUrl={mode === 'detail'}
          idPrefix={`deals-${period.id}`}
          empty={{ text: h.chipEmpty, showAll: h.showAll }}
          panels={HOLIDAY_VISA_FILTERS.map((f, i) => {
            const list = picks[i] ?? [];
            if (list.length === 0) return null;
            return (
              <div key={f}>
                {cards(list)}
                {more(f, list[0])}
              </div>
            );
          })}
        />
      </div>
    </div>
  );
}

/** Same heights as the loaded block. */
export function HolidayDealsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-busy="true" className="space-y-3">
      <div className="h-5 w-64 max-w-full animate-pulse rounded bg-ink-100" />
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="h-96 animate-pulse rounded-[var(--radius-card)] bg-ink-100" />
        ))}
      </div>
    </div>
  );
}
