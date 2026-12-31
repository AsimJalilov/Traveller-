import type { TransitVerdict } from '@travelapp/core';
import { TransitBadge } from '@/components/transit/transit-badge';
import { tripTransitVerdicts } from '@/lib/transit-trip';
import { transitChipText } from '@/lib/transit-view';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BedDouble,
  Check,
  ChevronRight,
  FileText,
  KeyRound,
  Luggage,
  Plane,
  Plus,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { format, getMessages, isLocale, plural, type Locale, type Messages } from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { FocusOnMount } from '@/components/trips/trip-actions';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { countdownText, tripRange } from '@/components/trips/trip-ui';
import { TripPromptButtons } from '@/components/travel-map/map-ui';
import { travelMapPrompts } from '@/lib/travel-map/prompts';
import type { TripSuggestion } from '@travelapp/core';
import { ButtonLink } from '@/components/ui/button';
import { DisclosureSummary } from '@/components/ui/disclosure';
import { InsetList, InsetRow } from '@/components/ui/inset-list';
import { requireUser } from '@/lib/auth/session';
import { TripPassportChip } from '@/components/passport/passport-ui';
import { viewerPassportCheck, type PassportContext } from '@/lib/passport';
import { pageMetadata } from '@/lib/seo';
import { listTripSummaries, tripUsage, type TripSummary } from '@/lib/trips';
import { ledgerPath, sharedLedgerList } from '@/lib/expenses';

export const dynamic = 'force-dynamic';

/** Past trips beyond this many are folded under a disclosure. */
const PAST_VISIBLE = 5;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).trips.title,
    path: '/trips',
    index: false,
  });
}

/** One trip as an inset row: flag, name, dates, bought / booked words, countdown on the right. */
function TripRow({
  t,
  locale,
  trip,
  pv,
  prompt,
  transit,
}: {
  t: Messages;
  locale: Locale;
  trip: TripSummary;
  pv: PassportContext;
  /** Səyahət xəritəm: "add this ended trip to the map?" (once per country, never automatic). */
  prompt?: TripSuggestion;
  /** Tranzit: worst verdict of the trip's connections (chip only for visa / ETA / conditional). */
  transit?: TransitVerdict;
}) {
  const tr = t.trips;
  const status = (done: boolean, text: string, Icon: typeof Plane) => (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden className="size-3.5" />
      {text}
      {done ? (
        <Check aria-hidden className="size-3.5 text-emerald-700" />
      ) : (
        <X aria-hidden className="size-3.5" />
      )}
    </span>
  );
  return (
    <li>
      <Link
        href={`/${locale}/trips/${trip.id}`}
        className="flex min-h-11 items-center gap-3 px-4 py-3 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
      >
        <span aria-hidden className="text-3xl leading-none">
          {trip.flag}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-headline">{trip.name}</span>
          <span className="block text-subhead text-secondary-label">
            {tripRange(locale, trip.startDate, trip.endDate)} ·{' '}
            {plural(locale, t.search.results.nights, trip.nights)}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote text-secondary-label">
            {status(
              trip.flightBought,
              trip.flightBought ? tr.flightBought : tr.flightNotBought,
              Plane,
            )}
            {status(
              trip.hotelBooked,
              trip.hotelBooked ? tr.hotelBooked : tr.hotelNotBooked,
              BedDouble,
            )}
            {trip.countdown.kind !== 'ended' && (
              <TripPassportChip
                tp={t.passportValidity}
                locale={locale}
                check={pv.tripCheck(trip)}
                expiresOn={pv.expiresOn}
              />
            )}
            {trip.countdown.kind !== 'ended' && transit && transitChipText(locale, transit) ? (
              <TransitBadge
                verdict={transit}
                label={transitChipText(locale, transit) ?? ''}
                size="sm"
                compact
              />
            ) : null}
          </span>
        </span>
        <span className="shrink-0 text-right text-subhead text-secondary-label">
          {countdownText(tr, locale, trip.countdown)}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-500" />
      </Link>
      {prompt ? (
        <div className="flex flex-col gap-2 px-4 pb-3 pl-[3.75rem] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-subhead text-secondary-label">{t.travelMap.trips.prompt}</p>
          <TripPromptButtons
            tm={t.travelMap}
            compact
            row={{
              tripId: prompt.tripId,
              title: trip.name,
              name: trip.name,
              kind: prompt.kind,
              days: prompt.days,
            }}
          />
        </div>
      ) : null}
    </li>
  );
}

const groupCls =
  'divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator';

function EmptyLinks({ t, locale }: { t: Messages['trips']; locale: Locale }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <ButtonLink variant="tinted" href={`/${locale}#weekend`}>
        <Luggage aria-hidden className="size-4" /> {t.weekendLink}
      </ButtonLink>
      <ButtonLink variant="plain" href={`/${locale}/search`}>
        <Search aria-hidden className="size-4" /> {t.searchLink}
      </ButtonLink>
    </div>
  );
}

export default async function TripsPage({ params, searchParams }: PageProps<'/[locale]/trips'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, '/trips');
  const t = getMessages(locale);
  const tr = t.trips;
  const [{ upcoming, past }, usage, shared, pv, mapPrompts] = await Promise.all([
    listTripSummaries(user.id, locale),
    tripUsage(user.id),
    sharedLedgerList(user.id, locale),
    viewerPassportCheck(user),
    travelMapPrompts(user),
  ]);
  const transitVerdicts = await tripTransitVerdicts(
    user,
    upcoming.map((x) => x.id),
  );
  const ex = t.expenses;
  const full = usage.used >= usage.limit;
  const pastShown = past.slice(0, PAST_VISIBLE);
  const pastMore = past.slice(PAST_VISIBLE);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1
              id="trips-title"
              tabIndex={-1}
              className="text-large-title text-label outline-none lg:text-[2.5rem] lg:leading-[3rem]"
            >
              {tr.title}
            </h1>
            {sp.toast === 'deleted' && <FocusOnMount id="trips-title" />}
            <p
              className={`mt-1 text-subhead ${full ? 'font-semibold text-amber-800' : 'text-secondary-label'}`}
            >
              {format(tr.usage, { used: usage.used, total: usage.limit })}
              {full && ` · ${tr.usageFull}`}
            </p>
          </div>
          <ButtonLink href={`/${locale}/trips/new`} className="w-full sm:w-auto">
            <Plus aria-hidden className="size-4" /> {tr.new}
          </ButtonLink>
        </header>
        <div className="mt-4">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={tr.toast} />
        </div>

        <div className="mt-4 flex flex-col gap-8">
          {upcoming.length === 0 && past.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-group bg-surface px-6 py-10 text-center ring-1 ring-separator">
              <Luggage aria-hidden className="size-10 text-ink-500" />
              <p className="text-headline">{tr.empty}</p>
              <p className="max-w-md text-subhead text-secondary-label">{tr.emptyHint}</p>
              <EmptyLinks t={tr} locale={locale} />
            </div>
          ) : (
            <>
              <section aria-labelledby="upcoming-title">
                <h2 id="upcoming-title" className="mb-2 px-1 text-title-2 text-label">
                  {tr.upcoming}
                </h2>
                {upcoming.length === 0 ? (
                  <div className="space-y-3 rounded-group bg-surface p-5 text-center text-subhead text-secondary-label ring-1 ring-separator">
                    <p>{tr.emptyUpcoming}</p>
                    <EmptyLinks t={tr} locale={locale} />
                  </div>
                ) : (
                  <ul className={groupCls}>
                    {upcoming.map((trip) => (
                      <TripRow
                        key={trip.id}
                        t={t}
                        locale={locale}
                        trip={trip}
                        pv={pv}
                        transit={transitVerdicts.get(trip.id)}
                      />
                    ))}
                  </ul>
                )}
              </section>
              {past.length > 0 && (
                <section aria-labelledby="past-title">
                  <h2 id="past-title" className="mb-2 px-1 text-title-2 text-label">
                    {tr.past}
                  </h2>
                  <ul className={groupCls}>
                    {pastShown.map((trip) => (
                      <TripRow
                        key={trip.id}
                        t={t}
                        locale={locale}
                        trip={trip}
                        pv={pv}
                        prompt={mapPrompts.get(trip.id)}
                      />
                    ))}
                    {pastMore.length > 0 && (
                      <li>
                        <details className="group/disclosure">
                          <DisclosureSummary title={plural(locale, tr.showPast, pastMore.length)} />
                          <ul className="divide-y divide-separator border-t border-separator">
                            {pastMore.map((trip) => (
                              <TripRow
                                key={trip.id}
                                t={t}
                                locale={locale}
                                trip={trip}
                                pv={pv}
                                prompt={mapPrompts.get(trip.id)}
                              />
                            ))}
                          </ul>
                        </details>
                      </li>
                    )}
                  </ul>
                </section>
              )}
            </>
          )}

          {/* Ledgers of other people's trips and plans this user joined */}
          {shared.length > 0 && (
            <section aria-labelledby="shared-expenses-title">
              <h2 id="shared-expenses-title" className="mb-2 px-1 text-title-2 text-label">
                {ex.shared.title}
              </h2>
              <ul className={groupCls} data-testid="shared-ledgers">
                {shared.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={ledgerPath(locale, { kind: s.kind, id: s.subjectId })}
                      className="flex min-h-11 items-center gap-3 px-4 py-3 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-headline">{s.title}</span>
                        <span className="block text-subhead text-secondary-label">
                          {s.dates} · {s.owner}
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-right text-subhead font-semibold ${s.direction === 'owes' ? 'text-rose-700' : s.direction === 'owed' ? 'text-emerald-700' : 'text-ink-700'}`}
                      >
                        {s.balance}
                        {s.readOnly && ` · ${ex.readOnlyBadge}`}
                      </span>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* More for trips: join a shared list, bookings, compensation claims. */}
          <InsetList
            id="trips-more"
            title={tr.more}
            footer={shared.length === 0 ? ex.shared.empty : undefined}
          >
            <InsetRow
              href={`/${locale}/expenses/join`}
              icon={<KeyRound className="size-[1.125rem]" />}
              title={ex.shared.joinByCode}
              subtitle={ex.shared.title}
            />
            <InsetRow
              href={`/${locale}/bookings`}
              icon={<Ticket className="size-[1.125rem]" />}
              title={t.nav.bookings}
            />
            <InsetRow
              href={`/${locale}/compensation/claims`}
              icon={<FileText className="size-[1.125rem]" />}
              title={t.nav.claims}
            />
          </InsetList>
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
