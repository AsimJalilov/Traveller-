import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BellRing,
  ExternalLink,
  FileCheck2,
  NotebookPen,
  Plane,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { formatMoney, getMessages, isLocale, plural, type Locale } from '@travelapp/i18n';
import {
  ESTIMATE_MAX_DAYS,
  MAX_TRAVELERS,
  STYLE_FACTORS,
  TRAVEL_STYLES,
  DESTINATION_AIRPORTS,
  bestTimePath,
  defaultInsuranceWindow,
} from '@travelapp/core';
import { BudgetCalculator } from '@/components/budget-calculator';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { Toast } from '@/components/admin/ui';
import { EsimSection } from '@/components/esim-section';
import { InsuranceSkeleton } from '@/components/insurance-comparison';
import { InsuranceSection } from '@/components/insurance-section';
import { ToursSection, ToursSkeleton } from '@/components/tours-section';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { BuyAdviceError, BuyAdviceNoChannel, BuyAdvicePanel } from '@/components/alerts/buy-advice';
import { adviceView } from '@/lib/buy-advice';
import {
  TripBookings,
  TripBuyAdviceSwitch,
  TripFlightAdvice,
  TripBudgetEdit,
  TripNotes,
  TripReminders,
  TripSettingsProvider,
} from '@/components/trips/trip-controls';
import { TripActionsMenu } from '@/components/trips/trip-actions';
import { CountdownPill, TripVisaWarning, tripRange } from '@/components/trips/trip-ui';
import { guideDestinations } from '@/lib/visa-guide';
import { VisaBadge } from '@/components/visa-badge';
import { Checklist } from '@/components/visa/checklist';
import { requireUser } from '@/lib/auth/session';
import { TripPassportCard } from '@/components/passport/passport-ui';
import { viewerPassportCheck } from '@/lib/passport';
import { pageMetadata } from '@/lib/seo';
import { todayUtc } from '@/lib/search/search';
import { loadTripDetail } from '@/lib/trips';
import { ExpensesCard } from '@/components/expenses/expenses-card';
import { ledgerCard } from '@/lib/expenses';
import { expenseRepo, getPrisma } from '@travelapp/db';
import { deleteTripAction } from '../actions';
import { TripAirportsSection } from '@/components/airports/trip-airports';
import { liveRoutesEnabled } from '@/lib/live-routes';
import { mapsEmbedKey } from '@/lib/maps-embed';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).trips.title,
    path: '/trips',
    index: false,
  });
}

const card = 'rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8';

function CardTitle({
  id,
  icon,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-lg font-bold">
      <span aria-hidden className="text-brand-600">
        {icon}
      </span>
      {children}
    </h2>
  );
}

export default async function TripPage({
  params,
  searchParams,
}: PageProps<'/[locale]/trips/[id]'>) {
  const { locale: l, id } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, `/trips/${id}`);
  const trip = await loadTripDetail(user, id, locale);
  const pv = await viewerPassportCheck(user);
  if (!trip) notFound();
  const t = getMessages(locale);
  const tr = t.trips;
  const expenseLedger = await expenseRepo.getLedgerFor(getPrisma(), { tripId: trip.id }, user.id);
  const ended = trip.countdown.kind === 'ended';
  // Started trips: the comparison uses the default 7-day window (no cover for past days).
  const upcoming = trip.startDate >= todayUtc();
  const insuranceDates = upcoming
    ? { startDate: trip.startDate, endDate: trip.endDate }
    : defaultInsuranceWindow(todayUtc());
  const hasGuide =
    !!trip.slug &&
    (await guideDestinations(user.passports[0]?.countryCode ?? 'AZ')).has(trip.destinationCode);
  const visaHref = trip.checklist
    ? `/${locale}/visa/${trip.checklist.slug}`
    : hasGuide
      ? `/${locale}/visa/${trip.slug}`
      : trip.slug
        ? `/${locale}/country/${trip.slug}`
        : `/${locale}/visa`;
  const money = (cents: number | null) =>
    cents !== null && trip.savedCurrency ? formatMoney(locale, cents, trip.savedCurrency) : null;
  const styleName = {
    budget: t.calculator.styleBudget,
    standard: t.calculator.styleStandard,
    comfort: t.calculator.styleComfort,
  }[trip.style];
  const e = trip.estimate;
  const advice = trip.buyAdvice;
  const advicePanel =
    advice === 'error' ? (
      <BuyAdviceError t={t} headingLevel="h3" className="shadow-none ring-ink-200" />
    ) : advice ? (
      <BuyAdvicePanel
        t={t}
        view={adviceView(locale, advice)}
        headingLevel="h3"
        className="shadow-none ring-ink-200"
        switchSlot={
          <>
            {!trip.hasChannel && (
              <BuyAdviceNoChannel t={t} href={`/${locale}/profile#notifications`} />
            )}
            <TripBuyAdviceSwitch
              label={t.buyAdvice.notifySwitch}
              hint={t.buyAdvice.notifySwitchHint}
            />
          </>
        }
      />
    ) : null;
  const bestTimeAirport = DESTINATION_AIRPORTS[trip.destinationCode];
  const bestTimeHref =
    bestTimeEnabled() && bestTimeAirport && bestTimeAirport !== trip.originAirport
      ? bestTimePath(locale, {
          origin: trip.originAirport,
          destination: bestTimeAirport,
          nights: trip.nights,
          travellers: Math.min(6, trip.travelers),
          style: trip.style,
        })
      : null;
  const deleteLabels = {
    delete: tr.delete,
    confirmTitle: tr.confirmDeleteTitle,
    confirmText: tr.confirmDelete,
    cancel: tr.form.cancel,
  };

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/trips`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {tr.backToList}
        </Link>
        <div className="mt-4">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={tr.toast} />
        </div>

        <TripSettingsProvider
          tripId={trip.id}
          initial={{
            flightBought: trip.flightBought,
            hotelBooked: trip.hotelBooked,
            ...trip.settings,
          }}
        >
          {/* 1. Header */}
          <header className={`${card} flex flex-col gap-4`}>
            <div className="flex items-start gap-4">
              <span
                aria-hidden
                className="grid size-16 shrink-0 place-items-center rounded-3xl bg-ink-50 text-4xl"
              >
                {trip.flag}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-3xl font-extrabold tracking-tight text-balance">{trip.name}</h1>
                <p className="mt-1 text-ink-500">
                  {tripRange(locale, trip.startDate, trip.endDate)} ·{' '}
                  {plural(locale, t.search.results.nights, trip.nights)} ·{' '}
                  {plural(locale, tr.travelers, trip.travelers)}
                </p>
              </div>
              <TripActionsMenu
                label={tr.actions}
                editHref={`/${locale}/trips/${trip.id}/edit`}
                editLabel={tr.edit}
                action={deleteTripAction}
                locale={locale}
                tripId={trip.id}
                labels={deleteLabels}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CountdownPill t={tr} locale={locale} countdown={trip.countdown} large />
            </div>
            <TripVisaWarning
              t={t}
              type={trip.visaType}
              helperHref={visaHref}
              insuranceHref={trip.insuranceRequired ? '#insurance' : undefined}
            />
            {trip.countdown.kind !== 'ended' && (
              <TripPassportCard
                tp={t.passportValidity}
                locale={locale}
                check={pv.tripCheck(trip)}
                rule={pv.rule(trip.destinationCode)}
                expiresOn={pv.expiresOn}
              />
            )}
          </header>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <div className="min-w-0 space-y-6 lg:col-span-3">
              {/* 2. Flight & hotel */}
              <section aria-labelledby="bookings-title" className={card}>
                <CardTitle id="bookings-title" icon={<Plane className="size-5" />}>
                  {tr.flightHotel}
                </CardTitle>
                <div className="mt-5">
                  <TripBookings
                    t={tr}
                    flight={{ href: trip.flightHref, savedPrice: money(trip.savedPriceCents) }}
                    hotel={{ href: trip.hotelHref, savedPrice: money(trip.savedHotelCents) }}
                    searchHref={trip.searchHref}
                    hotelSearchHref={trip.hotelSearchHref}
                    flightExtra={
                      ended ? null : (
                        <TripFlightAdvice
                          panel={advicePanel}
                          watchOff={
                            <p className="my-2 text-sm text-ink-500" data-testid="buy-advice-off">
                              {t.buyAdvice.watchOff}{' '}
                              <a
                                href="#reminders-title"
                                className="inline-flex min-h-11 items-center font-semibold text-brand-600 hover:underline"
                              >
                                {t.buyAdvice.watchOffLink}
                              </a>
                            </p>
                          }
                          extra={
                            bestTimeHref && (
                              <Link
                                href={bestTimeHref}
                                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
                              >
                                <TrendingDown aria-hidden className="size-4" />
                                {t.bestTime.entry.trip}
                              </Link>
                            )
                          }
                        />
                      )
                    }
                  />
                </div>
              </section>

              {/* Airports: the order of the journey, under the flight / hotel card */}
              <TripAirportsSection
                t={t.airportGuide}
                locale={locale}
                tripId={trip.id}
                view={trip.airports}
                hasTransits={trip.transitAirports.length > 0}
                card={card}
                mapsEmbedKey={mapsEmbedKey()}
                liveRoutes={liveRoutesEnabled()}
              />

              {/* 3. Visa */}
              <section aria-labelledby="visa-title" className={card}>
                <CardTitle id="visa-title" icon={<FileCheck2 className="size-5" />}>
                  {tr.visa}
                </CardTitle>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  {trip.visaType ? (
                    <VisaBadge type={trip.visaType} label={t.visaType[trip.visaType]} />
                  ) : null}
                  {trip.visaType === 'visa_free' ? (
                    <span className="text-ink-700">{tr.visaFree}</span>
                  ) : null}
                </div>
                {trip.checklist ? (
                  <div className="mt-5">
                    <Checklist
                      locale={locale}
                      t={t.visa}
                      checklistId={trip.checklist.id}
                      items={trip.checklist.items}
                      initialChecked={trip.checklist.checked}
                      signedIn
                      signInHref={`/${locale}/sign-in`}
                    />
                    <Link
                      href={`/${locale}/visa/${trip.checklist.slug}`}
                      className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-600 hover:underline"
                    >
                      {tr.checklistAll}
                    </Link>
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-ink-500">
                    <p>{tr.noChecklist}</p>
                    <Link
                      href={visaHref}
                      className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-brand-600 hover:underline"
                    >
                      {tr.visaHelper}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </Link>
                  </div>
                )}
              </section>

              {/* Shared expenses: who owes whom */}
              <ExpensesCard
                t={t.expenses}
                href={`/${locale}/trips/${trip.id}/expenses`}
                card={ledgerCard(expenseLedger, locale)}
                mode={expenseLedger ? 'ledger' : 'start'}
              />

              {/* 5. Budget */}
              <section aria-labelledby="budget-title" className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle id="budget-title" icon={<Wallet className="size-5" />}>
                      {tr.budget}
                    </CardTitle>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset">
                      <Sparkles aria-hidden className="size-3.5" />
                      {t.calculator.estimateBadge}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-sm text-ink-500">
                  {`${styleName} · ${plural(locale, t.calculator.daysCount, trip.days)} · ${plural(locale, tr.travelers, trip.travelers)}`}
                </p>
                {trip.budgetSkipped ? (
                  <p className="mt-4 text-sm text-ink-500">{tr.budgetEnded}</p>
                ) : !e ? (
                  <p role="alert" className="mt-4 text-sm font-medium text-amber-800">
                    {tr.budgetError}
                  </p>
                ) : (
                  <div className="mt-4 rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100">
                    <p className="text-sm font-medium text-ink-500">{e.display.totalLabel}</p>
                    <p className="mt-0.5 text-3xl font-extrabold tracking-tight tabular-nums">
                      {e.display.total}
                    </p>
                    <p className="text-sm text-ink-500 tabular-nums">{e.display.perPerson}</p>
                    <dl className="mt-4 divide-y divide-ink-100 border-y border-ink-100 text-sm">
                      {[
                        [e.display.flightLabel, e.display.flight ?? t.calculator.noPriceYet],
                        [e.display.hotelLabel, e.display.hotel ?? t.calculator.noPriceYet],
                        [e.display.dailyLabel, e.display.daily ?? t.calculator.dailyNoData],
                        ...(trip.visaType !== 'visa_free'
                          ? [[t.calculator.visaFeeNotIncluded, '—']]
                          : []),
                      ].map(([k, v]) => (
                        <div key={k} className="flex items-baseline justify-between gap-3 py-2.5">
                          <dt className="min-w-0 text-ink-700">{k}</dt>
                          <dd className="shrink-0 text-right font-semibold whitespace-nowrap tabular-nums">
                            {v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-xs leading-relaxed text-ink-500">
                      {t.calculator.disclaimer}
                    </p>
                    {e.isMock && (
                      <p className="mt-1 text-xs text-ink-500">{t.search.results.mockNotice}</p>
                    )}
                  </div>
                )}
                {!trip.budgetSkipped &&
                  (trip.slug ? (
                    <div className="mt-4">
                      <TripBudgetEdit label={tr.budgetChange} closeLabel={tr.budgetClose}>
                        <BudgetCalculator
                          embedded
                          locale={locale}
                          slug={trip.slug}
                          labels={{
                            c: t.calculator,
                            visaType: t.visaType,
                            mockNotice: t.search.results.mockNotice,
                            rateLimited: t.weekend.rateLimited,
                            retry: t.weekend.retry,
                            flightLink: t.weekend.flight,
                            hotelLink: t.weekend.hotel,
                            opensPartner: t.weekend.opensPartner,
                            sponsored: t.search.results.sponsored,
                          }}
                          config={{
                            styles: TRAVEL_STYLES,
                            factors: STYLE_FACTORS,
                            maxDays: ESTIMATE_MAX_DAYS,
                            maxTravelers: MAX_TRAVELERS,
                            defaultDays: Math.min(trip.days, ESTIMATE_MAX_DAYS),
                            defaultTravelers: trip.travelers,
                            defaultStyle: trip.style,
                            today: todayUtc(),
                            defaultStartDate: trip.startDate,
                            currency: e?.currency ?? user.currency,
                            hasGuide: e
                              ? e.dailySource !== 'custom' && e.dailyCents !== null
                              : true,
                          }}
                          visa={{ type: trip.visaType, helperHref: visaHref }}
                          saveToTrip={{
                            tripId: trip.id,
                            labels: {
                              save: tr.budgetSave,
                              saved: tr.toast.updated,
                              limit: tr.budgetLimit,
                              error: tr.budgetSaveError,
                            },
                          }}
                        />
                      </TripBudgetEdit>
                    </div>
                  ) : (
                    <Link
                      href={`/${locale}/trips/${trip.id}/edit`}
                      className="mt-4 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50"
                    >
                      {tr.editTrip}
                    </Link>
                  ))}
              </section>
            </div>

            <div className="min-w-0 space-y-6 lg:col-span-2">
              {/* 6. Reminders */}
              <section aria-labelledby="reminders-title" className={card}>
                <CardTitle id="reminders-title" icon={<BellRing className="size-5" />}>
                  {tr.reminders.title}
                </CardTitle>
                <div className="mt-4">
                  <TripReminders
                    t={tr}
                    locale={locale}
                    ended={ended}
                    hasChecklist={trip.checklist !== null}
                    hasChannel={trip.hasChannel}
                    channelsHref={`/${locale}/profile#notifications`}
                  />
                </div>
              </section>

              {/* 4. eSIM */}
              <EsimSection
                t={t}
                locale={locale}
                countryCode={trip.destinationCode}
                offers={trip.esim}
                stacked
              />

              {/* Tours (below eSIM, streamed) */}
              <Suspense fallback={<ToursSkeleton locale={locale} stacked />}>
                <ToursSection
                  locale={locale}
                  countryCode={trip.destinationCode}
                  currency={user.currency}
                  stacked
                />
              </Suspense>

              {/* 7. Notes */}
              <section aria-labelledby="notes-title" className={card}>
                <CardTitle id="notes-title" icon={<NotebookPen className="size-5" />}>
                  {tr.notes.title}
                </CardTitle>
                <div className="mt-4">
                  <TripNotes t={tr.notes} tripId={trip.id} initial={trip.notes ?? ''} />
                </div>
              </section>
            </div>
          </div>

          {/* Insurance comparison: a full-width row under the grid (table on desktop). */}
          <Suspense
            fallback={
              <InsuranceSkeleton
                labels={{ title: t.insurance.title, disclaimer: t.insurance.disclaimer }}
                className="mt-6"
              />
            }
          >
            <InsuranceSection
              locale={locale}
              countryCode={trip.destinationCode}
              startDate={insuranceDates.startDate}
              endDate={insuranceDates.endDate}
              travelers={trip.travelers}
              visaType={trip.visaType}
              currency={user.currency}
              dateRange={upcoming ? tripRange(locale, trip.startDate, trip.endDate) : undefined}
              changeDatesHref={`/${locale}/trips/${trip.id}/edit`}
              className="mt-6"
            />
          </Suspense>
        </TripSettingsProvider>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
