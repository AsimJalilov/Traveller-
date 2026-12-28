import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Info, Search, TrendingDown } from 'lucide-react';
import {
  FARE_CALENDAR_NIGHTS,
  REQUEST_LIMITS,
  addMonths,
  bestTimePath,
  fareCalendarPath,
  parseFareCalendarQuery,
  type FareCalendarQueryResult,
} from '@travelapp/core';
import { format, getMessages, isLocale, plural, regionName } from '@travelapp/i18n';
import {
  FareCalendar,
  type CalendarNav,
  type CalendarStatus,
} from '@/components/fare-calendar/fare-calendar';
import { FareCalendarSignIn } from '@/components/fare-calendar/sign-in-card';
import type { CalendarLabels } from '@/components/fare-calendar/types';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TripLimitCard, TripVisaWarning } from '@/components/trips/trip-ui';
import { VisaBadge } from '@/components/visa-badge';
import { getCurrentUser } from '@/lib/auth/session';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { displayCurrency } from '@/lib/currency';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { getFareCalendar, rawFareCalendarQuery } from '@/lib/search/fare-calendar';
import { publishedHolidays } from '@/lib/holidays';
import {
  calendarCells,
  holidayDayMap,
  monthLabel,
  weekdayNames,
} from '@/lib/search/fare-calendar-view';
import { todayUtc } from '@/lib/search/search';
import { pageMetadata } from '@/lib/seo';
import { tripUsage } from '@/lib/trips';
import { getDestinations } from '@/lib/visa';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/calendar'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return pageMetadata(locale, {
    title: getMessages(locale).calendar.metaTitle,
    path: '/calendar',
    index: false,
  });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CalendarPage({
  params,
  searchParams,
}: PageProps<'/[locale]/calendar'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const get = (k: string) => one(sp[k]) ?? null;
  const t = getMessages(locale);
  const c = t.calendar;
  const user = await getCurrentUser().catch(() => null);

  const title = (
    <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{c.title}</h1>
  );
  const shell = (children: React.ReactNode) => (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        {children}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );

  // Guests: one sign-in line only; no prices, no provider calls.
  if (!user) {
    const qs = new URLSearchParams();
    for (const k of ['from', 'to', 'month', 'nights', 'asked']) {
      const v = get(k);
      if (v) qs.set(k, v);
    }
    return shell(
      <>
        {title}
        <FareCalendarSignIn t={t} locale={locale} next={`/${locale}/calendar?${qs}`} />
      </>,
    );
  }

  const today = todayUtc();
  const raw = rawFareCalendarQuery(get, user);
  let originError: string | null = null;
  let parsed: FareCalendarQueryResult = parseFareCalendarQuery(raw, today);
  // Bad month / nights fall back to the defaults; a bad origin to the home airport.
  for (let i = 0; i < 3 && !parsed.ok; i++) {
    if (parsed.field === 'origin') {
      originError = c.originInvalid;
      raw.origin = raw.origin === user.homeAirport ? null : user.homeAirport;
    } else if (parsed.field === 'month') raw.month = null;
    else if (parsed.field === 'nights') raw.nights = null;
    else break;
    parsed = parseFareCalendarQuery(raw, today);
  }
  if (!parsed.ok)
    return shell(
      <>
        {title}
        <div className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-ink-200 p-6">
          <p className="text-ink-700">{c.invalidRoute}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/${locale}/search`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Search aria-hidden className="size-4" />
              {c.goSearch}
            </Link>
            <Link
              href={`/${locale}#destinations`}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              {c.seeVisaFree}
            </Link>
          </div>
        </div>
      </>,
    );

  const q = parsed.query;
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const [allowed, destinations, usage] = await Promise.all([
    withinLimit(REQUEST_LIMITS.search, await clientIp()),
    getDestinations(passport, locale),
    tripUsage(user.id, today),
  ]);
  const data = allowed ? await getFareCalendar(user, q) : null;
  const dest = (destinations ?? []).find((d) => d.code === q.countryCode);
  const countryName = dest?.name ?? regionName(locale, q.countryCode);

  const href = (over: { month?: string; nights?: number }) =>
    fareCalendarPath(locale, {
      origin: q.origin,
      destination: q.destination,
      month: q.month,
      nights: q.nights,
      ...over,
    });
  const months = data?.months ?? {
    first: today.slice(0, 7),
    last: addMonths(today.slice(0, 7), 11),
  };
  const nightsText = plural(locale, c.nightsCount, q.nights);
  // Links with a trip length that is not a chip ("asked") open the nearest chip and say so.
  const asked = Number(get('asked'));
  const nightsNote =
    Number.isInteger(asked) && asked > 0 && asked <= 30 && asked !== q.nights
      ? format(c.nightsAdjusted, {
          requested: plural(locale, c.nightsCount, asked),
          shown: nightsText,
        })
      : null;
  const labels: CalendarLabels = {
    prevMonth: c.prevMonth,
    nextMonth: c.nextMonth,
    view: c.view,
    viewGrid: c.viewGrid,
    viewList: c.viewList,
    legendTitle: c.legendTitle,
    legend: c.legend,
    pickDay: c.pickDay,
    close: c.close,
    createAlert: c.createAlert,
    addTrip: c.addTrip,
    searchFlight: c.searchFlight,
    opensPartner: t.weekend.opensPartner,
    sponsored: t.search.results.sponsored,
    nightsLabel: c.nightsLabel,
    origin: c.origin,
    originApply: c.originApply,
    empty: c.empty,
    listCaption: c.listCaption,
    colDepart: c.colDepart,
    colReturn: c.colReturn,
    colPrice: c.colPrice,
    colBand: c.colBand,
    sortBy: c.sortBy,
    sortPrice: c.sortPrice,
    sortDate: c.sortDate,
    listEmpty: c.listEmpty,
    holidayLegend: t.holidays.calendarMarkerLegend,
    holidayLink: t.holidays.calendarDayLink,
  };
  const nav: CalendarNav = {
    monthLabel: monthLabel(locale, q.month),
    prevHref: q.month > months.first ? href({ month: addMonths(q.month, -1) }) : null,
    nextHref: q.month < months.last ? href({ month: addMonths(q.month, 1) }) : null,
    nights: q.nights,
    nightsOptions: FARE_CALENDAR_NIGHTS.map((n) => ({
      n,
      label: plural(locale, c.nightsCount, n),
      href: href({ nights: n }),
    })),
    origin: q.origin,
    originError,
    originBase: `/${locale}/calendar?${new URLSearchParams({ to: q.destination, month: q.month, nights: String(q.nights) })}`,
  };
  const status: CalendarStatus = !allowed
    ? { kind: 'message', text: c.rateLimited, retry: c.retry }
    : !data
      ? { kind: 'message', text: c.error, retry: c.retry }
      : {
          kind: 'ok',
          weeks: calendarCells(
            data,
            locale,
            t,
            holidayDayMap(await publishedHolidays(), locale, t),
          ),
          empty: data.calendar.pricedDays === 0,
        };
  const visaType = dest?.type ?? null;

  return shell(
    <>
      <header>
        {title}
        <p className="mt-2 text-ink-500">
          {format(c.subtitle, {
            origin: q.origin,
            destination: `${countryName} (${q.destination})`,
            nights: nightsText,
          })}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {visaType === 'visa_free' ? (
            <VisaBadge type={visaType} label={t.visaType[visaType]} />
          ) : (
            <TripVisaWarning
              t={t}
              type={visaType}
              helperHref={dest ? `/${locale}/visa/${dest.slug}` : `/${locale}/visa`}
            />
          )}
          {bestTimeEnabled() && (
            <Link
              href={bestTimePath(locale, {
                origin: q.origin,
                destination: q.destination,
                nights: q.nights,
              })}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
            >
              <TrendingDown aria-hidden className="size-4" />
              {t.bestTime.entry.calendar}
            </Link>
          )}
        </div>
        {nightsNote && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-900 ring-1 ring-brand-100">
            <Info aria-hidden className="size-4 shrink-0" />
            {nightsNote}
          </p>
        )}
      </header>

      <FareCalendar
        labels={labels}
        nav={nav}
        status={status}
        weekdays={weekdayNames(locale)}
        currencyNote={format(c.perPerson, {
          currency: data?.currency ?? displayCurrency(user.currency),
        })}
        nightsText={nightsText}
        listCaption={format(c.listCaption, { month: nav.monthLabel })}
        tripLimit={
          usage.used >= usage.limit ? (
            <TripLimitCard t={t.trips} locale={locale} n={usage.limit} premium={usage.premium} />
          ) : null
        }
      />

      {data?.isMock && (
        <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {c.mockNotice}
        </p>
      )}
    </>,
  );
}
