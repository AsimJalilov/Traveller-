import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  BellPlus,
  CalendarDays,
  ExternalLink,
  Plane,
  Ticket,
  TrendingDown,
} from 'lucide-react';
import type { TripOption } from '@travelapp/core';
import { addDays, bestTimePath, fareCalendarPath, roomsFor } from '@travelapp/core';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import {
  format,
  formatDate,
  formatMoney,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { VisaBadge } from '@/components/visa-badge';
import { SaveTripButton, type SaveTripLabels } from '@/components/trips/save-trip-button';
import { partnerHref } from '@/lib/search/search';

export interface TripCountry {
  name: string;
  flag: string;
  slug: string | null;
  stale: boolean;
}

export function TripCard({
  t,
  locale,
  option: o,
  country,
  travelers,
  budgetCents,
  currency,
  rank,
  origin,
  compact = false,
  headingLevel = 'h3',
  save,
  visaNote,
  badges,
  actions,
}: {
  t: Messages;
  locale: Locale;
  option: TripOption;
  country: TripCountry;
  travelers: number;
  budgetCents: number;
  currency: string;
  rank: number;
  origin: string;
  /**
   * Weekend trips: no budget bar, budget text or rank; total shown as "from"; partner
   * buttons at the bottom instead of the alert / booking / country links.
   */
  compact?: boolean;
  headingLevel?: 'h3' | 'h4';
  /** "Save trip" (Səfərlərim): labels, sign-in state and the id when already saved. */
  save?: { labels: SaveTripLabels; signedIn: boolean; savedId: string | null; returnPath: string };
  /** Holiday deals: visa note / warning under the badges (weekend cards never needed one). */
  visaNote?: React.ReactNode;
  /** Extra chips next to the visa badge (e.g. the passport chip). */
  badges?: React.ReactNode;
  /** Compact cards: extra links under the partner buttons (e.g. price alert). */
  actions?: React.ReactNode;
}) {
  const Heading = headingLevel;
  const r = t.search.results;
  const money = (c: number) => formatMoney(locale, c, currency);
  const date = (iso: string) =>
    formatDate(locale, new Date(`${iso}T00:00:00Z`), {
      ...(compact ? { weekday: 'short' } : {}),
      day: 'numeric',
      month: 'short',
    });
  const diff = budgetCents - o.totalCents;
  const share = budgetCents > 0 ? Math.min(100, Math.round((o.totalCents / budgetCents) * 100)) : 0;
  const headingId = `trip-${compact ? `${o.departDate}-` : ''}${o.destinationCode}`;
  const flightHref = partnerHref(
    o.flight.provider,
    'flight',
    o.destinationCode,
    o.flight.bookingUrl,
  );
  const hotelHref = partnerHref(o.hotel.provider, 'hotel', o.destinationCode, o.hotel.bookingUrl);

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift"
    >
      <header className="flex min-w-0 items-start gap-3">
        <span aria-hidden className="text-4xl leading-none">
          {country.flag}
        </span>
        <div className="min-w-0 flex-1">
          <Heading
            id={headingId}
            className={compact ? 'text-lg font-bold text-balance' : 'truncate text-lg font-bold'}
          >
            {country.name}
          </Heading>
          <p className="text-sm text-ink-500">
            {date(o.departDate)} {compact ? '→' : '–'} {date(o.returnDate)} ·{' '}
            {plural(locale, r.nights, o.nights)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <VisaBadge type={o.visa.type} label={t.visaType[o.visa.type]} />
            {badges}
            {!compact && rank === 1 && o.withinBudget && (
              <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                {r.cheapest}
              </span>
            )}
          </div>
        </div>
      </header>

      {visaNote}

      {compact ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-sm text-ink-500">{r.total}</span>
          <span className="text-2xl font-extrabold tracking-tight whitespace-nowrap sm:text-3xl">
            {format(t.weekend.totalFrom, { amount: money(o.totalCents) })}
          </span>
        </p>
      ) : (
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm text-ink-500">{r.total}</span>
            <span className="text-3xl font-extrabold tracking-tight">{money(o.totalCents)}</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-sm">
            <span
              className={diff >= 0 ? 'font-medium text-emerald-700' : 'font-medium text-rose-600'}
            >
              {format(diff >= 0 ? r.budgetLeft : r.budgetOver, { amount: money(Math.abs(diff)) })}
            </span>
            {travelers > 1 && (
              <span className="text-ink-500">
                {format(r.perPerson, { amount: money(o.perPersonCents) })}
              </span>
            )}
          </div>
          <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100">
            <div
              className={`h-full rounded-full ${o.withinBudget ? 'bg-emerald-500' : 'bg-rose-500'}`}
              style={{ width: `${share}%` }}
            />
          </div>
        </div>
      )}

      <dl className="divide-y divide-ink-100 rounded-2xl bg-ink-50 text-sm">
        <Row
          icon={<Plane className="size-4" />}
          label={r.flight}
          detail={`${plural(locale, r.flightFor, travelers)} · ${o.flight.transfers === 0 ? r.direct : plural(locale, r.transfers, o.flight.transfers)}`}
          amount={money(o.flightTotalCents)}
          href={compact ? null : flightHref}
          cta={r.bookFlight}
          sponsored={r.sponsored}
        />
        <Row
          icon={<BedDouble className="size-4" />}
          label={r.hotel}
          detail={`${plural(locale, r.rooms, roomsFor(travelers))} · ${plural(locale, r.nights, o.nights)}`}
          amount={money(o.hotelTotalCents)}
          href={compact ? null : hotelHref}
          cta={r.bookHotel}
          sponsored={r.sponsored}
        />
      </dl>

      {o.exceedsMaxStay && o.visa.maxStayDays !== null && (
        <ul className="space-y-1.5 text-sm">
          <li className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2 text-rose-700">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {format(r.exceedsMaxStay, { days: o.visa.maxStayDays })}
          </li>
        </ul>
      )}

      {compact ? (
        <div className="mt-auto flex flex-col gap-2 sm:flex-row">
          <PartnerButton
            href={flightHref}
            label={t.weekend.flight}
            opens={t.weekend.opensPartner}
            sponsored={r.sponsored}
            primary
          />
          <PartnerButton
            href={hotelHref}
            label={t.weekend.hotel}
            opens={t.weekend.opensPartner}
            sponsored={r.sponsored}
          />
        </div>
      ) : (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/${locale}/alerts?${new URLSearchParams({
              origin,
              destination: o.destinationCode,
              departFrom: o.departDate,
              departTo: addDays(o.departDate, 14),
              nights: String(o.nights),
              // Suggest a target ~10% below today's flight price per person.
              maxPrice: String(
                Math.max(10, Math.floor((o.flight.pricePerPersonCents * 0.9) / 100)),
              ),
            })}#new`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-100"
          >
            <BellPlus aria-hidden className="size-4" />
            {t.alerts.trackPrice}
          </Link>
          <Link
            href={`/${locale}/book?${new URLSearchParams({
              origin,
              destination: o.destinationCode,
              depart: o.flight.departDate,
              return: o.flight.returnDate,
              adults: String(Math.min(6, travelers)),
            })}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            <Ticket aria-hidden className="size-4" />
            {t.book.cta}
          </Link>
          <Link
            href={fareCalendarPath(locale, {
              origin,
              destination: o.airport,
              month: o.departDate.slice(0, 7),
              nights: o.nights,
            })}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
          >
            <CalendarDays aria-hidden className="size-4" />
            {t.calendar.otherDates}
          </Link>
          {bestTimeEnabled() && (
            <Link
              href={bestTimePath(locale, {
                origin,
                destination: o.airport,
                nights: o.nights,
                travellers: Math.min(6, travelers),
              })}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
            >
              <TrendingDown aria-hidden className="size-4" />
              {t.bestTime.entry.search}
            </Link>
          )}
          {country.slug && (
            <Link
              href={`/${locale}/country/${country.slug}`}
              className="text-sm font-semibold text-brand-600 hover:underline"
            >
              {r.countryPage}
              <ArrowRight aria-hidden className="ml-1 inline size-4" />
            </Link>
          )}
        </div>
      )}
      {compact && actions}
      {save && (
        <SaveTripButton
          locale={locale}
          labels={save.labels}
          signedIn={save.signedIn}
          savedId={save.savedId}
          returnPath={save.returnPath}
          payload={{
            destinationCode: o.destinationCode,
            startDate: o.departDate,
            endDate: o.returnDate,
            travelers,
            style: 'budget',
            originAirport: origin,
            flightUrl: o.flight.bookingUrl,
            hotelUrl: o.hotel.bookingUrl,
            savedPriceCents: o.flightTotalCents,
            savedHotelCents: o.hotelTotalCents,
            savedCurrency: currency,
          }}
        />
      )}
    </article>
  );
}

function PartnerButton({
  href,
  label,
  opens,
  sponsored,
  primary = false,
}: {
  href: string;
  label: string;
  opens: string;
  sponsored: string;
  primary?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored nofollow noopener"
      title={sponsored}
      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
        primary
          ? 'bg-brand-600 text-white hover:bg-brand-700'
          : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
      }`}
    >
      {label}
      <ExternalLink aria-hidden className="size-4" />
      <span className="sr-only"> {opens}</span>
    </a>
  );
}

function Row({
  icon,
  label,
  detail,
  amount,
  href,
  cta,
  sponsored,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
  amount: string;
  href: string | null;
  cta: string;
  sponsored: string;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-3.5 py-3">
      <dt className="contents">
        <span aria-hidden className="row-span-2 text-brand-600">
          {icon}
        </span>
        <span className="col-start-2 font-medium">{label}</span>
      </dt>
      <dd className="col-start-2 row-start-2 truncate text-xs text-ink-500">{detail}</dd>
      <dd className="col-start-3 row-span-2 row-start-1 text-right">
        <span className="block font-bold whitespace-nowrap">{amount}</span>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="sponsored nofollow noopener"
            title={sponsored}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
          >
            {cta}
            <ExternalLink aria-hidden className="size-3" />
          </a>
        )}
      </dd>
    </div>
  );
}
