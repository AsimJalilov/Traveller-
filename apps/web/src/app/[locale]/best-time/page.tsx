import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CircleHelp, Info, Search, Sparkles, Star } from 'lucide-react';
import {
  BEST_TIME_MAX_TRAVELLERS,
  FARE_CALENDAR_NIGHTS,
  REQUEST_LIMITS,
  TRAVEL_STYLES,
  fareCalendarPath,
} from '@travelapp/core';
import {
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { AdvisorPanel } from '@/components/best-time/advisor-panel';
import { ConfidenceTag } from '@/components/best-time/confidence-tag';
import { BestTimeShell } from '@/components/best-time/controls';
import { MonthBars } from '@/components/best-time/month-bars';
import { RetryButton } from '@/components/retry-button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { VisaBadge } from '@/components/visa-badge';
import { getCurrentUser } from '@/lib/auth/session';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { advisorAllowance, loadBestTime, rawBestTime } from '@/lib/best-time/service';
import type { OutlookView } from '@/lib/best-time/view';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { pageMetadata } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/best-time'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return pageMetadata(locale, {
    title: getMessages(locale).bestTime.metaTitle,
    path: '/best-time',
    index: false,
  });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const QUERY_KEYS = ['to', 'from', 'nights', 'travellers', 'style'] as const;

function Message({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-ink-200 p-6">
      {children}
    </div>
  );
}

function Headline({ v, t }: { v: OutlookView; t: Messages }) {
  const b = t.bestTime;
  const h = v.headline;
  return (
    <section
      aria-labelledby="bt-headline"
      className="relative overflow-hidden rounded-[var(--radius-card)] bg-white p-5 pl-6 shadow-soft ring-1 ring-ink-100 sm:p-6 sm:pl-7"
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-100" />
      <h2
        id="bt-headline"
        className="text-2xl font-extrabold tracking-tight text-balance text-ink-900"
      >
        {h.title}
      </h2>
      {h.kind === 'ok' && (
        <>
          {h.seasonLine && <p className="mt-1 text-ink-700">{h.seasonLine}</p>}
          <p className="mt-4 text-3xl font-extrabold text-ink-900 tabular-nums">{h.big}</p>
          <p className="mt-1 text-sm text-ink-700">{h.small}</p>
          <div className="mt-2 flex items-center gap-1">
            <ConfidenceTag level={h.confidence} text={h.confidenceFull} className="text-sm" />
            <details className="relative">
              <summary
                aria-label={b.confidence.help}
                className="grid size-11 cursor-pointer list-none place-items-center rounded-full text-ink-500 hover:bg-ink-50 hover:text-ink-900 [&::-webkit-details-marker]:hidden"
              >
                <CircleHelp aria-hidden className="size-4" />
              </summary>
              <p className="absolute top-11 left-0 z-10 w-72 max-w-[calc(100vw-3rem)] rounded-xl bg-white p-3 text-xs leading-relaxed text-ink-700 shadow-soft ring-1 ring-ink-200">
                {b.confidence.helpBody}
              </p>
            </details>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={h.openHref}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              {h.openText}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
            {h.alertHref && (
              <Link
                href={h.alertHref}
                className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
              >
                {b.actions.alert}
              </Link>
            )}
          </div>
        </>
      )}
      {h.kind === 'thin' && <p className="mt-2 text-ink-700">{h.body}</p>}
      <div className="mt-4 space-y-1 text-sm text-ink-700">
        <p>{v.included}</p>
        {v.notIncluded.map((x) => (
          <p key={x} className="flex items-center gap-1.5">
            <Info aria-hidden className="size-4 shrink-0" />
            {x}
          </p>
        ))}
      </div>
    </section>
  );
}

function SeasonTiles({ v, t }: { v: OutlookView; t: Messages }) {
  return (
    <section aria-labelledby="bt-seasons" className="mt-8">
      <h2 id="bt-seasons" className="text-xl font-bold text-ink-900">
        {t.bestTime.seasonsTitle}
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {v.seasons.map((s) => (
          <li
            key={s.season}
            className="flex min-w-0 flex-col gap-1 rounded-[var(--radius-card)] bg-white p-4 shadow-soft ring-1 ring-ink-100"
          >
            <h3 className="font-bold text-ink-900">{s.name}</h3>
            <p className="text-xs break-words text-ink-500">{s.monthsText}</p>
            <p className="mt-1 text-lg font-extrabold text-ink-900 tabular-nums">
              {s.typicalText ?? '—'}
            </p>
            <p className="flex items-center gap-1 text-sm text-ink-700">
              {s.rank === 1 && <Star aria-hidden className="size-4" />}
              {s.rankText ?? t.bestTime.season.thin}
            </p>
            {s.rank !== null && <ConfidenceTag level={s.confidence} text={s.confidenceFull} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function BestTimePage({
  params,
  searchParams,
}: PageProps<'/[locale]/best-time'>) {
  const { locale: l } = await params;
  if (!isLocale(l) || !bestTimeEnabled()) notFound();
  const locale: Locale = l;
  const sp = await searchParams;
  const get = (k: string) => one(sp[k]) ?? null;
  const t = getMessages(locale);
  const b = t.bestTime;
  const user = await getCurrentUser().catch(() => null);

  const shell = (
    title: string,
    children: React.ReactNode,
    crumb?: { name: string; href: string },
  ) => (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        {crumb && (
          <nav aria-label={b.breadcrumb} className="mb-3 text-sm text-ink-500">
            <Link
              href={crumb.href}
              className="inline-flex min-h-11 items-center font-medium text-brand-700 hover:underline"
            >
              {crumb.name}
            </Link>
            <span aria-hidden className="px-1.5">
              {'›'}
            </span>
            <span aria-current="page">{b.title}</span>
          </nav>
        )}
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h1>
        {children}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );

  // Guests: sign-in card with a return URL; no prices, no provider or model calls.
  if (!user) {
    const qs = new URLSearchParams();
    for (const k of [...QUERY_KEYS, 'view']) {
      const v = get(k);
      if (v) qs.set(k, v);
    }
    return shell(
      b.title,
      <div className="mt-6 flex flex-col gap-3 rounded-[var(--radius-card)] bg-white px-5 py-4 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-3 font-medium text-ink-700">
          <Sparkles aria-hidden className="size-6 shrink-0 text-brand-600" />
          {b.signIn.body}
        </p>
        <Link
          href={`/${locale}/sign-in?${new URLSearchParams({ next: `/${locale}/best-time?${qs}` })}`}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {b.signIn.cta}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>,
    );
  }

  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return shell(
      b.title,
      <Message>
        <p className="text-ink-700">{b.error.rateLimited}</p>
        <RetryButton label={b.retry} />
      </Message>,
    );

  const raw = rawBestTime(get, user.homeAirport);
  let load = await loadBestTime(user, raw, locale);
  let originError: string | null = null;
  // A bad origin falls back to the home airport (then GYD), like the calendar.
  if (load.kind === 'invalid' && load.field === 'origin') {
    originError = b.originInvalid;
    load = await loadBestTime(
      user,
      { ...raw, from: raw.from === user.homeAirport ? null : user.homeAirport },
      locale,
    );
  }
  const passport = user.passports[0]?.countryCode ?? 'AZ';

  if (load.kind === 'no_airport') {
    const dest = (await getDestinations(passport, locale))?.find(
      (d) => d.code === load.countryCode,
    );
    return shell(
      b.title,
      <Message>
        <p className="text-ink-700">{b.noAirport}</p>
        <Link
          href={dest ? `/${locale}/country/${dest.slug}#calculator` : `/${locale}/search`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {b.noAirportCta}
        </Link>
      </Message>,
    );
  }
  if (load.kind === 'invalid')
    return shell(
      b.title,
      <Message>
        <p className="text-ink-700">{b.error.invalid}</p>
        <Link
          href={`/${locale}/search`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Search aria-hidden className="size-4" />
          {t.calendar.goSearch}
        </Link>
      </Message>,
    );

  const query = load.query;
  const dest = (await getDestinations(passport, locale))?.find((d) => d.code === query.countryCode);
  const destinationName = dest?.name ?? regionName(locale, query.countryCode);
  const crumb = dest
    ? { name: destinationName, href: `/${locale}/country/${dest.slug}` }
    : undefined;
  const title = `${b.titleFor.replace('{destination}', destinationName)}`;
  const qs = new URLSearchParams({
    to: query.destination,
    from: query.origin,
    nights: String(query.nights),
    travellers: String(query.travellers),
    style: query.style,
  }).toString();
  const view = get('view') === 'table' ? 'table' : 'chart';
  const controls = {
    labels: {
      nights: b.nights,
      travellers: b.travellers,
      less: b.travellersLess,
      more: b.travellersMore,
      style: b.style.label,
      origin: b.origin,
      apply: b.originApply,
      updating: b.updating,
      originError,
    },
    state: {
      basePath: `/${locale}/best-time`,
      to: query.destination,
      origin: query.origin,
      nights: query.nights,
      travellers: query.travellers,
      style: query.style,
      view: view === 'table' ? 'table' : null,
      nightsOptions: FARE_CALENDAR_NIGHTS.map((n) => ({
        n,
        label: plural(locale, t.calendar.nightsCount, n),
      })),
      styleOptions: TRAVEL_STYLES.map((s) => ({ value: s, label: b.style[s] })),
      maxTravellers: BEST_TIME_MAX_TRAVELLERS,
    },
  };

  if (load.kind === 'provider_failed')
    return shell(
      title,
      <BestTimeShell {...controls}>
        <Message>
          <p className="text-ink-700">{b.error.provider}</p>
          <RetryButton label={b.retry} />
        </Message>
      </BestTimeShell>,
      crumb,
    );

  const v = load.view;
  const allowance = await advisorAllowance(user.id);
  const calendarHref = fareCalendarPath(locale, {
    origin: query.origin,
    destination: query.destination,
    nights: query.nights,
  });

  return shell(
    title,
    <>
      <p className="mt-2 text-ink-500">{v.subtitle}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {dest && <VisaBadge type={dest.type} label={t.visaType[dest.type]} />}
        {v.isMock && (
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
            {b.demo}
          </span>
        )}
      </div>
      <BestTimeShell {...controls}>
        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="min-w-0 lg:col-span-3">
            <Headline v={v} t={t} />
            <SeasonTiles v={v} t={t} />
            <MonthBars
              months={v.months}
              initialView={view}
              labels={{
                title: b.monthsTitle,
                list: b.monthsList,
                viewLabel: b.view.label,
                chart: b.view.chart,
                table: b.view.table,
                caption: v.tableCaption,
                colMonth: b.table.month,
                colFrom: b.table.from,
                colTypical: b.table.typical,
                colRank: b.table.rank,
                colConfidence: b.table.confidence,
                colNote: b.table.note,
                colActions: b.table.actions,
                tie: b.tie,
                noData: b.noData,
                failed: b.monthFailed,
                visaLate: b.visaLeadWarn,
                calendar: b.actions.calendar,
                alert: b.actions.alert,
                trip: b.actions.trip,
              }}
            />
            <div className="mt-6 space-y-3 text-sm text-ink-700">
              {v.alertHistory && <p>{v.alertHistory}</p>}
              {v.visa && (
                <div className="flex flex-col gap-2 rounded-xl bg-white p-4 ring-1 ring-ink-100">
                  <VisaBadge type={v.visa.type} label={t.visaType[v.visa.type]} />
                  <p>{v.visa.block}</p>
                  <Link
                    href={dest ? `/${locale}/visa/${dest.slug}` : `/${locale}/visa`}
                    className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
                  >
                    {b.visaGuide}
                  </Link>
                </div>
              )}
              <p className="flex gap-1.5 text-ink-500">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                {b.disclaimer}
              </p>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-2">
            <div className="lg:sticky lg:top-24">
              <AdvisorPanel
                key={qs}
                locale={locale}
                qs={qs}
                t={t.advisor}
                allowance={{ ...allowance, resetAt: allowance.resetAt?.toISOString() ?? null }}
                hasHoliday={v.hasHoliday}
                monthLabels={Object.fromEntries(v.months.map((m) => [m.month, m.label]))}
                calendarHref={calendarHref}
                premiumHref={`/${locale}/premium`}
              />
            </div>
          </div>
        </div>
      </BestTimeShell>
    </>,
    crumb,
  );
}
