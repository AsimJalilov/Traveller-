import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BedDouble,
  Check,
  KeyRound,
  Luggage,
  Plane,
  Plus,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import { format, getMessages, isLocale, plural, type Locale, type Messages } from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { FocusOnMount } from '@/components/trips/trip-actions';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { CountdownPill, tripRange } from '@/components/trips/trip-ui';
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

function Chip({
  on,
  onText,
  offText,
  icon,
}: {
  on: boolean;
  onText: string;
  offText: string;
  icon: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${on ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-ink-50 text-ink-500 ring-ink-200'}`}
    >
      <span aria-hidden>{icon}</span>
      {on ? onText : offText}
      {on ? <Check aria-hidden className="size-3" /> : <X aria-hidden className="size-3" />}
    </span>
  );
}

function TripRow({
  t,
  locale,
  trip,
  pv,
}: {
  t: Messages;
  locale: Locale;
  trip: TripSummary;
  pv: PassportContext;
}) {
  const tr = t.trips;
  return (
    <li>
      <Link
        href={`/${locale}/trips/${trip.id}`}
        className="flex h-full flex-col gap-3 rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className="text-3xl leading-none">
            {trip.flag}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-balance">{trip.name}</h3>
            <p className="text-sm text-ink-500">
              {tripRange(locale, trip.startDate, trip.endDate)} ·{' '}
              {plural(locale, t.search.results.nights, trip.nights)}
            </p>
          </div>
          <CountdownPill t={tr} locale={locale} countdown={trip.countdown} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip
            on={trip.flightBought}
            onText={tr.flightBought}
            offText={tr.flightNotBought}
            icon={<Plane className="size-3" />}
          />
          <Chip
            on={trip.hotelBooked}
            onText={tr.hotelBooked}
            offText={tr.hotelNotBooked}
            icon={<BedDouble className="size-3" />}
          />
          {trip.countdown.kind !== 'ended' && (
            <TripPassportChip
              tp={t.passportValidity}
              locale={locale}
              check={pv.tripCheck(trip)}
              expiresOn={pv.expiresOn}
            />
          )}
        </div>
      </Link>
    </li>
  );
}

function EmptyLinks({ t, locale }: { t: Messages['trips']; locale: Locale }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Link
        href={`/${locale}#weekend`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
      >
        <Luggage aria-hidden className="size-4" /> {t.weekendLink}
      </Link>
      <Link
        href={`/${locale}/search`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
      >
        <Search aria-hidden className="size-4" /> {t.searchLink}
      </Link>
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
  const [{ upcoming, past }, usage, shared, pv] = await Promise.all([
    listTripSummaries(user.id, locale),
    tripUsage(user.id),
    sharedLedgerList(user.id, locale),
    viewerPassportCheck(user),
  ]);
  const ex = t.expenses;
  const full = usage.used >= usage.limit;
  const pastShown = past.slice(0, PAST_VISIBLE);
  const pastMore = past.slice(PAST_VISIBLE);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <Luggage className="size-6" aria-hidden />
            </span>
            <div>
              <h1
                id="trips-title"
                tabIndex={-1}
                className="text-3xl font-extrabold tracking-tight outline-none"
              >
                {tr.title}
              </h1>
              {sp.toast === 'deleted' && <FocusOnMount id="trips-title" />}
              <p className="mt-1.5 max-w-2xl text-ink-500">{tr.subtitle}</p>
              <p
                className={`mt-2 text-sm font-semibold ${full ? 'text-amber-800' : 'text-ink-700'}`}
              >
                {format(tr.usage, { used: usage.used, total: usage.limit })}
                {full && ` · ${tr.usageFull}`}
              </p>
            </div>
          </div>
          <Link
            href={`/${locale}/trips/new`}
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 sm:w-auto"
          >
            <Plus aria-hidden className="size-4" /> {tr.new}
          </Link>
        </div>
        <div className="mt-6">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={tr.toast} />
        </div>

        {upcoming.length === 0 && past.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-[1.75rem] border-2 border-dashed border-ink-100 px-6 py-12 text-center">
            <Luggage aria-hidden className="size-10 text-ink-500" />
            <p className="text-lg font-semibold">{tr.empty}</p>
            <p className="max-w-md text-ink-500">{tr.emptyHint}</p>
            <EmptyLinks t={tr} locale={locale} />
          </div>
        ) : (
          <>
            <section aria-labelledby="upcoming-title" className="mt-4">
              <h2 id="upcoming-title" className="text-lg font-bold">
                {tr.upcoming}
              </h2>
              {upcoming.length === 0 ? (
                <div className="mt-3 space-y-3 rounded-2xl bg-ink-50 p-5 text-center text-sm text-ink-500">
                  <p>{tr.emptyUpcoming}</p>
                  <EmptyLinks t={tr} locale={locale} />
                </div>
              ) : (
                <ul className="mt-3 grid gap-4 md:grid-cols-2">
                  {upcoming.map((trip) => (
                    <TripRow key={trip.id} t={t} locale={locale} trip={trip} pv={pv} />
                  ))}
                </ul>
              )}
            </section>
            {past.length > 0 && (
              <section aria-labelledby="past-title" className="mt-10">
                <h2 id="past-title" className="text-lg font-bold">
                  {tr.past}
                </h2>
                <ul className="mt-3 grid gap-4 md:grid-cols-2">
                  {pastShown.map((trip) => (
                    <TripRow key={trip.id} t={t} locale={locale} trip={trip} pv={pv} />
                  ))}
                </ul>
                {pastMore.length > 0 && (
                  <details className="mt-4">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-600">
                      {plural(locale, tr.showPast, pastMore.length)}
                    </summary>
                    <ul className="mt-3 grid gap-4 md:grid-cols-2">
                      {pastMore.map((trip) => (
                        <TripRow key={trip.id} t={t} locale={locale} trip={trip} pv={pv} />
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            )}
          </>
        )}

        {/* Ledgers of other people's trips and plans this user joined */}
        <section aria-labelledby="shared-expenses-title" className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="shared-expenses-title" className="flex items-center gap-2 text-lg font-bold">
              <ReceiptText aria-hidden className="size-5 text-brand-600" /> {ex.shared.title}
            </h2>
            <Link
              href={`/${locale}/expenses/join`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
            >
              <KeyRound aria-hidden className="size-4" /> {ex.shared.joinByCode}
            </Link>
          </div>
          {shared.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">{ex.shared.empty}</p>
          ) : (
            <ul className="mt-3 grid gap-4 md:grid-cols-2" data-testid="shared-ledgers">
              {shared.map((s) => (
                <li key={s.id}>
                  <Link
                    href={ledgerPath(locale, { kind: s.kind, id: s.subjectId })}
                    className="flex h-full flex-col gap-1 rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                  >
                    <span className="text-lg font-bold">{s.title}</span>
                    <span className="text-sm text-ink-500">
                      {s.dates} · {s.owner}
                    </span>
                    <span
                      className={`mt-1 text-sm font-semibold ${s.direction === 'owes' ? 'text-rose-700' : s.direction === 'owed' ? 'text-emerald-700' : 'text-ink-700'}`}
                    >
                      {s.balance}
                      {s.readOnly && ` · ${ex.readOnlyBadge}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
