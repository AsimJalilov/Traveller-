import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BedDouble,
  CalendarDays,
  ExternalLink,
  FileCheck2,
  IdCard,
  NotebookPen,
  Plane,
  PlaneTakeoff,
  ReceiptText,
  Route,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { format, formatMoney, getMessages, isLocale, plural, type Locale } from '@travelapp/i18n';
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
  OpenRemindersButton,
  PrepStatus,
  TripBookingDetails,
  TripBookingStatus,
  TripBuyAdviceSwitch,
  TripFlightAdvice,
  TripBudgetEdit,
  TripNextStep,
  TripNotes,
  TripReminders,
  TripRemindersSheet,
  TripSettingsProvider,
} from '@/components/trips/trip-controls';
import { DisclosureRow } from '@/components/ui/disclosure';
import { InsetList, InsetRow } from '@/components/ui/inset-list';
import { OpenDetailsLink } from '@/components/ui/open-details-link';
import { TripActionsMenu } from '@/components/trips/trip-actions';
import { CountdownPill, tripRange } from '@/components/trips/trip-ui';
import { guideDestinations } from '@/lib/visa-guide';
import { VisaBadge } from '@/components/visa-badge';
import { Checklist } from '@/components/visa/checklist';
import { requireUser } from '@/lib/auth/session';
import { TripPassportCard } from '@/components/passport/passport-ui';
import { viewerPassportCheck } from '@/lib/passport';
import { pageMetadata } from '@/lib/seo';
import { todayUtc } from '@/lib/search/search';
import { checklistProgress, loadTripDetail } from '@/lib/trips';
import { ledgerCard } from '@/lib/expenses';
import { expenseRepo, getPrisma } from '@travelapp/db';
import { deleteTripAction } from '../actions';
import { TripAirportsSection } from '@/components/airports/trip-airports';
import { liveRoutesEnabled } from '@/lib/live-routes';
import { mapsEmbedKey } from '@/lib/maps-embed';
import { TripFlightsPanel } from '@/components/flights/flights-panel';
import { TransitBadge } from '@/components/transit/transit-badge';
import { TransitResult } from '@/components/transit/transit-result';
import { TripHeldVisas } from '@/components/transit/trip-held-visas';
import { heldLabelsOf } from '@/components/transit/held-labels';
import { loadTripTransit } from '@/lib/transit-trip';
import { transitChipText } from '@/lib/transit-view';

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
  const expenseCard = ledgerCard(expenseLedger, locale);
  const deleteLabels = {
    delete: tr.delete,
    confirmTitle: tr.confirmDeleteTitle,
    confirmText: tr.confirmDelete,
    cancel: tr.form.cancel,
  };

  const passportCheck = ended ? null : pv.tripCheck(trip);
  const progress = checklistProgress(trip.checklist);
  const visaLeft = progress ? progress.requiredTotal - progress.requiredDone : 0;
  const visaValue = progress
    ? format(t.visa.progress, { done: progress.requiredDone, total: progress.requiredTotal })
    : trip.visaType
      ? t.visaType[trip.visaType]
      : undefined;
  const flightRow = { href: trip.flightHref, savedPrice: money(trip.savedPriceCents) };
  const hotelRow = { href: trip.hotelHref, savedPrice: money(trip.savedHotelCents) };
  const pp = tr.prep;
  const passportValue = !passportCheck
    ? null
    : passportCheck.status === 'ok'
      ? { done: true, text: pp.passportOk }
      : passportCheck.status === 'tight'
        ? { done: false, text: pp.passportTight }
        : passportCheck.status === 'no_rule'
          ? { done: false, text: pp.passportNoRule }
          : passportCheck.status === 'no_expiry'
            ? { done: false, text: pp.passportNoDate }
            : { done: false, text: pp.passportProblem };
  const passportProblem =
    !!passportCheck && ['fails', 'ends_during_trip', 'expired'].includes(passportCheck.status);
  const visaFreeOk = trip.visaType === 'visa_free';
  const transit = ended ? null : await loadTripTransit(user, trip.id, locale);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={`/${locale}/trips`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-medium text-tint hover:bg-tint-soft"
        >
          <ArrowLeft className="size-4" aria-hidden /> {tr.backToList}
        </Link>
        <div className="mt-2">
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
          {/* Header: where, when, how long until; the "…" menu holds the rest. */}
          <header className="mt-2 flex items-start gap-4">
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-group bg-surface text-4xl ring-1 ring-separator"
            >
              {trip.flag}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="text-large-title text-balance text-label">{trip.name}</h1>
              <p className="mt-1 text-body text-secondary-label">
                {tripRange(locale, trip.startDate, trip.endDate)} ·{' '}
                {plural(locale, t.search.results.nights, trip.nights)} ·{' '}
                {plural(locale, tr.travelers, trip.travelers)}
              </p>
              <div className="mt-2">
                <CountdownPill t={tr} locale={locale} countdown={trip.countdown} />
              </div>
            </div>
            <TripActionsMenu
              label={tr.actions}
              editHref={`/${locale}/trips/${trip.id}/edit`}
              editLabel={tr.edit}
              remindersLabel={tr.reminders.title}
              action={deleteTripAction}
              locale={locale}
              tripId={trip.id}
              labels={deleteLabels}
            />
          </header>

          {!ended && (
            <div className="mt-5">
              <TripNextStep
                t={tr}
                flight={flightRow}
                hotel={hotelRow}
                searchHref={trip.searchHref}
                hotelSearchHref={trip.hotelSearchHref}
                visa={
                  trip.checklist && visaLeft > 0
                    ? { href: `/${locale}/visa/${trip.checklist.slug}`, label: pp.visaDocs }
                    : null
                }
              />
            </div>
          )}

          <div className="mt-8 flex flex-col gap-8">
            {/* Hazırlıq: four rows, each opens its detail in place. */}
            <InsetList title={pp.title} id="prep">
              <DisclosureRow
                id="flight"
                icon={<Plane className="size-[1.125rem]" />}
                title={tr.flight}
                value={<TripBookingStatus kind="flight" t={tr} />}
              >
                <TripBookingDetails
                  kind="flight"
                  t={tr}
                  row={flightRow}
                  searchHref={trip.searchHref}
                  hotelSearchHref={trip.hotelSearchHref}
                  extra={
                    ended ? null : (
                      <TripFlightAdvice
                        panel={advicePanel}
                        watchOff={
                          <p
                            className="my-2 text-subhead text-secondary-label"
                            data-testid="buy-advice-off"
                          >
                            {t.buyAdvice.watchOff}{' '}
                            <OpenRemindersButton className="inline-flex min-h-11 items-center font-semibold text-tint hover:underline">
                              {t.buyAdvice.watchOffLink}
                            </OpenRemindersButton>
                          </p>
                        }
                        extra={
                          bestTimeHref && (
                            <Link
                              href={bestTimeHref}
                              className="inline-flex min-h-11 items-center gap-1.5 text-subhead font-semibold text-tint hover:underline"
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
              </DisclosureRow>
              {trip.flights.enabled && (
                <DisclosureRow
                  id="flight-status"
                  open={trip.flights.attention}
                  icon={<PlaneTakeoff className="size-[1.125rem]" />}
                  title={t.flightAlerts.rowTitle}
                  value={
                    <span
                      className={trip.flights.attention ? 'font-semibold text-amber-800' : ''}
                      data-testid="flight-row-value"
                    >
                      {trip.flights.headline}
                    </span>
                  }
                >
                  <TripFlightsPanel
                    v={trip.flights}
                    t={t.flightAlerts}
                    locale={locale}
                    tripId={trip.id}
                    defaultDate={
                      trip.startDate >= trip.flights.window.min
                        ? trip.startDate
                        : trip.flights.window.min
                    }
                    hasChannel={trip.hasChannel}
                    channelsHref={`/${locale}/profile#notifications`}
                  />
                </DisclosureRow>
              )}
              {transit && (
                <DisclosureRow
                  id="transit"
                  open={transit.view.needsAck}
                  icon={<Route className="size-[1.125rem]" />}
                  title={t.transit.trip.row}
                  subtitle={format(t.transit.trip.via, {
                    airports: transit.view.airports.join(', '),
                  })}
                  value={
                    transit.view.verdict === 'ok' ? (
                      <PrepStatus done text={t.transit.trip.ok} />
                    ) : transit.view.verdict ? (
                      <TransitBadge
                        verdict={transit.view.verdict}
                        label={transitChipText(locale, transit.view.verdict) ?? ''}
                        size="sm"
                      />
                    ) : undefined
                  }
                >
                  <TransitResult view={transit.view} t={t.transit} showSummary={false} />
                  <TripHeldVisas
                    tripId={trip.id}
                    locale={locale}
                    initial={transit.held}
                    labels={heldLabelsOf(t.transit.held, t.visaList.visaNames)}
                    t={t.transit.held}
                  />
                </DisclosureRow>
              )}
              <DisclosureRow
                id="hotel"
                icon={<BedDouble className="size-[1.125rem]" />}
                title={tr.hotel}
                value={<TripBookingStatus kind="hotel" t={tr} />}
              >
                <TripBookingDetails
                  kind="hotel"
                  t={tr}
                  row={hotelRow}
                  searchHref={trip.searchHref}
                  hotelSearchHref={trip.hotelSearchHref}
                />
              </DisclosureRow>
              <DisclosureRow
                id="visa"
                icon={<FileCheck2 className="size-[1.125rem]" />}
                title={pp.visa}
                subtitle={
                  trip.visaType === 'visa_free'
                    ? undefined
                    : trip.visaType
                      ? tr.visaLine[trip.visaType]
                      : tr.visaUnknown
                }
                value={
                  visaValue ? (
                    <PrepStatus done={progress ? visaLeft === 0 : visaFreeOk} text={visaValue} />
                  ) : undefined
                }
              >
                <div className="flex flex-wrap items-center gap-2 text-subhead">
                  {trip.visaType ? (
                    <VisaBadge type={trip.visaType} label={t.visaType[trip.visaType]} />
                  ) : null}
                  {visaFreeOk ? <span className="text-ink-700">{tr.visaFree}</span> : null}
                  {trip.insuranceRequired && (
                    <OpenDetailsLink
                      target="insurance"
                      className="inline-flex min-h-11 items-center font-semibold text-tint hover:underline"
                    >
                      {t.insurance.seeInsurance}
                    </OpenDetailsLink>
                  )}
                </div>
                {trip.checklist ? (
                  <div className="mt-3">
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
                      className="mt-2 inline-flex min-h-11 items-center gap-1 text-subhead font-semibold text-tint hover:underline"
                    >
                      {tr.checklistAll}
                    </Link>
                  </div>
                ) : (
                  <div className="mt-2 text-subhead text-secondary-label">
                    <p>{tr.noChecklist}</p>
                    <Link
                      href={visaHref}
                      className="inline-flex min-h-11 items-center gap-1 font-semibold text-tint hover:underline"
                    >
                      {tr.visaHelper}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </Link>
                  </div>
                )}
              </DisclosureRow>
              {passportCheck && passportValue && (
                <DisclosureRow
                  id="passport"
                  open={passportProblem}
                  icon={<IdCard className="size-[1.125rem]" />}
                  title={pp.passport}
                  value={<PrepStatus done={passportValue.done} text={passportValue.text} />}
                >
                  <TripPassportCard
                    tp={t.passportValidity}
                    locale={locale}
                    check={passportCheck}
                    rule={pv.rule(trip.destinationCode)}
                    expiresOn={pv.expiresOn}
                  />
                </DisclosureRow>
              )}
            </InsetList>

            {/* Planlama: budget, shared expenses, notes. */}
            <InsetList title={pp.planning} id="planning">
              <InsetRow
                href={`/${locale}/trips/${trip.id}/plan`}
                icon={<CalendarDays className="size-[1.125rem]" />}
                title={t.dayPlan.row}
                subtitle={trip.plan.text}
              />
              <DisclosureRow
                id="budget"
                icon={<Wallet className="size-[1.125rem]" />}
                title={tr.budget}
                subtitle={`${styleName} · ${plural(locale, t.calculator.daysCount, trip.days)} · ${plural(locale, tr.travelers, trip.travelers)}`}
                value={e && !trip.budgetSkipped ? `~${e.display.total}` : undefined}
              >
                {trip.budgetSkipped ? (
                  <p className="text-subhead text-secondary-label">{tr.budgetEnded}</p>
                ) : !e ? (
                  <p role="alert" className="text-subhead font-medium text-amber-800">
                    {tr.budgetError}
                  </p>
                ) : (
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-subhead text-secondary-label">{e.display.totalLabel}</p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-caption text-amber-800 ring-1 ring-amber-200 ring-inset">
                        <Sparkles aria-hidden className="size-3.5" />
                        {t.calculator.estimateBadge}
                      </span>
                    </div>
                    <p className="text-title-2 tabular-nums">{e.display.total}</p>
                    <p className="text-subhead text-secondary-label tabular-nums">
                      {e.display.perPerson}
                    </p>
                    <dl className="mt-3 divide-y divide-separator border-y border-separator text-subhead">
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
                    <p className="mt-3 text-footnote text-secondary-label">
                      {t.calculator.disclaimer}
                      {e.isMock && ` ${t.search.results.mockNotice}`}
                    </p>
                  </div>
                )}
                {!trip.budgetSkipped &&
                  (trip.slug ? (
                    <div className="mt-3">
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
                      className="mt-3 inline-flex min-h-11 items-center text-subhead font-semibold text-tint hover:underline"
                    >
                      {tr.editTrip}
                    </Link>
                  ))}
              </DisclosureRow>
              <InsetRow
                href={`/${locale}/trips/${trip.id}/expenses`}
                icon={<ReceiptText className="size-[1.125rem]" />}
                title={t.expenses.card.title}
                subtitle={expenseCard ? expenseCard.balance : t.expenses.card.start}
              />
              <DisclosureRow
                id="notes"
                icon={<NotebookPen className="size-[1.125rem]" />}
                title={tr.notes.title}
                subtitle={trip.notes ? trip.notes.slice(0, 60) : tr.notes.private}
              >
                <TripNotes t={tr.notes} tripId={trip.id} initial={trip.notes ?? ''} />
              </DisclosureRow>
            </InsetList>

            {/* Səfər üçün: airports and partner offers as closed rows (offers stay in the HTML). */}
            <section aria-labelledby="for-trip-title">
              <h2 id="for-trip-title" className="mb-2 px-1 text-title-2 text-label">
                {t.country.forTrip}
              </h2>
              <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
                <TripAirportsSection
                  t={t.airportGuide}
                  locale={locale}
                  tripId={trip.id}
                  view={trip.airports}
                  hasTransits={trip.transitAirports.length > 0}
                  card=""
                  collapsible
                  mapsEmbedKey={mapsEmbedKey()}
                  liveRoutes={liveRoutesEnabled()}
                />
                <li>
                  <EsimSection
                    t={t}
                    locale={locale}
                    countryCode={trip.destinationCode}
                    offers={trip.esim}
                    stacked
                    collapsible
                  />
                </li>
                <li>
                  <Suspense
                    fallback={
                      <InsuranceSkeleton
                        labels={{ title: t.insurance.title, disclaimer: t.insurance.disclaimer }}
                        collapsible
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
                      dateRange={
                        upcoming ? tripRange(locale, trip.startDate, trip.endDate) : undefined
                      }
                      changeDatesHref={`/${locale}/trips/${trip.id}/edit`}
                      collapsible
                    />
                  </Suspense>
                </li>
                <li>
                  <Suspense fallback={<ToursSkeleton locale={locale} collapsible />}>
                    <ToursSection
                      locale={locale}
                      countryCode={trip.destinationCode}
                      currency={user.currency}
                      stacked
                      collapsible
                    />
                  </Suspense>
                </li>
              </ul>
            </section>
          </div>

          <TripRemindersSheet title={tr.reminders.title} closeLabel={tr.budgetClose}>
            <TripReminders
              t={tr}
              locale={locale}
              ended={ended}
              hasChecklist={trip.checklist !== null}
              hasChannel={trip.hasChannel}
              channelsHref={`/${locale}/profile#notifications`}
            />
          </TripRemindersSheet>
        </TripSettingsProvider>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
