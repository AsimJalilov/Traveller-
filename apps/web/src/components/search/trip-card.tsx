import Link from 'next/link';
import {
  AlertTriangle,
  BedDouble,
  BellPlus,
  CalendarDays,
  ExternalLink,
  Plane,
  Route,
  Ticket,
  TrendingDown,
} from 'lucide-react';
import type { TransitVerdict, TripOption } from '@travelapp/core';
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
import type { SaveTripLabels } from '@/components/trips/save-trip-button';
import { buttonClass } from '@/components/ui/button';
import { TransitBadge } from '@/components/transit/transit-badge';
import { transitChipText } from '@/lib/transit-view';
import { TripCardMenu, type TripMenuItem } from './trip-card-menu';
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
  origin,
  compact = false,
  headingLevel = 'h3',
  save,
  visaNote,
  badges,
  actions,
  transit,
}: {
  t: Messages;
  locale: Locale;
  option: TripOption;
  country: TripCountry;
  travelers: number;
  budgetCents: number;
  currency: string;
  origin: string;
  /**
   * Weekend trips: no budget bar or budget text; total shown as "from"; the flight partner
   * link is the one button, the hotel link and "Save trip" sit in the "…" menu.
   */
  compact?: boolean;
  headingLevel?: 'h3' | 'h4';
  /** "Save trip" (Səfərlərim): labels, sign-in state and the id when already saved. */
  save?: { labels: SaveTripLabels; signedIn: boolean; savedId: string | null; returnPath: string };
  /** Holiday deals: visa note / warning under the badges (weekend cards never needed one). */
  visaNote?: React.ReactNode;
  /** Extra chips next to the visa badge (e.g. the passport chip). */
  badges?: React.ReactNode;
  /** Compact cards: extra links under the action row (e.g. price alert). */
  actions?: React.ReactNode;
  /**
   * Tranzit (flights with transfers): compact badge when the connection airports are known
   * (never green; unknown → "Tranzit: yoxlayın"), and "Tranzit vizasını yoxla" in "…".
   */
  transit?: { verdict: TransitVerdict | null; checkerHref: string };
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
  const menuItems: TripMenuItem[] = compact
    ? [
        {
          href: hotelHref,
          label: t.weekend.hotel,
          icon: <BedDouble className="size-[1.125rem]" />,
          partner: { title: r.sponsored, opens: t.weekend.opensPartner },
        },
      ]
    : [
        // Partner pages for the flight and the hotel alone (the card's one button books both).
        {
          href: flightHref,
          label: r.bookFlight,
          icon: <Plane className="size-[1.125rem]" />,
          partner: { title: r.sponsored, opens: t.weekend.opensPartner },
        },
        {
          href: hotelHref,
          label: r.bookHotel,
          icon: <BedDouble className="size-[1.125rem]" />,
          partner: { title: r.sponsored, opens: t.weekend.opensPartner },
        },
        {
          href: `/${locale}/alerts?${new URLSearchParams({
            origin,
            destination: o.destinationCode,
            departFrom: o.departDate,
            departTo: addDays(o.departDate, 14),
            nights: String(o.nights),
            // Suggest a target ~10% below today's flight price per person.
            maxPrice: String(Math.max(10, Math.floor((o.flight.pricePerPersonCents * 0.9) / 100))),
          })}#new`,
          label: t.alerts.trackPrice,
          icon: <BellPlus className="size-[1.125rem]" />,
        },
        {
          href: fareCalendarPath(locale, {
            origin,
            destination: o.airport,
            month: o.departDate.slice(0, 7),
            nights: o.nights,
          }),
          label: t.calendar.otherDates,
          icon: <CalendarDays className="size-[1.125rem]" />,
        },
        ...(bestTimeEnabled()
          ? [
              {
                href: bestTimePath(locale, {
                  origin,
                  destination: o.airport,
                  nights: o.nights,
                  travellers: Math.min(6, travelers),
                }),
                label: t.bestTime.entry.search,
                icon: <TrendingDown className="size-[1.125rem]" />,
              },
            ]
          : []),
        ...(transit
          ? [
              {
                href: transit.checkerHref,
                label: t.transit.menu,
                icon: <Route className="size-[1.125rem]" />,
              },
            ]
          : []),
      ];
  const transitChip = transit?.verdict ? transitChipText(locale, transit.verdict) : null;

  return (
    <article
      aria-labelledby={headingId}
      className={`flex flex-1 flex-col rounded-group bg-surface ring-1 ring-separator transition hover:shadow-lift ${compact ? 'gap-3 p-4' : 'gap-4 p-5'}`}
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
            {/* The title is the way to the country page (no separate "Ölkə haqqında" button). */}
            {country.slug ? (
              <Link
                href={`/${locale}/country/${country.slug}`}
                className="-my-2.5 inline-flex min-h-11 items-center rounded-sm hover:text-tint hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
              >
                {country.name}
              </Link>
            ) : (
              country.name
            )}
          </Heading>
          <p className="text-sm text-ink-500">
            {date(o.departDate)} {compact ? '→' : '–'} {date(o.returnDate)} ·{' '}
            {plural(locale, r.nights, o.nights)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <VisaBadge type={o.visa.type} label={t.visaType[o.visa.type]} />
            {badges}
            {compact && (
              // Weekend / holiday cards: the price shares the badge line; the breakdown is one line.
              <span className="ml-auto text-right">
                <span className="sr-only">{r.total}: </span>
                <span className="text-title-3 font-bold whitespace-nowrap text-label">
                  {format(t.weekend.totalFrom, { amount: money(o.totalCents) })}
                </span>
              </span>
            )}
          </div>
        </div>
      </header>

      {visaNote}

      {compact ? (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-subhead text-secondary-label">
          <span className="inline-flex items-center gap-1.5">
            <Plane aria-hidden className="size-4" />
            {r.flight} {money(o.flightTotalCents)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BedDouble aria-hidden className="size-4" />
            {r.hotel} {money(o.hotelTotalCents)} · {plural(locale, r.nights, o.nights)}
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

      {!compact && (
        <dl className="divide-y divide-ink-100 rounded-2xl bg-ink-50 text-sm">
          <Row
            icon={<Plane className="size-4" />}
            label={r.flight}
            detail={`${plural(locale, r.flightFor, travelers)} · ${o.flight.transfers === 0 ? r.direct : plural(locale, r.transfers, o.flight.transfers)}`}
            amount={money(o.flightTotalCents)}
          />
          <Row
            icon={<BedDouble className="size-4" />}
            label={r.hotel}
            detail={`${plural(locale, r.rooms, roomsFor(travelers))} · ${plural(locale, r.nights, o.nights)}`}
            amount={money(o.hotelTotalCents)}
          />
        </dl>
      )}

      {transit?.verdict && transitChip ? (
        <p className="-mt-1">
          <TransitBadge verdict={transit.verdict} label={transitChip} size="sm" compact />
        </p>
      ) : null}

      {o.exceedsMaxStay && o.visa.maxStayDays !== null && (
        <ul className="space-y-1.5 text-sm">
          <li className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2 text-rose-700">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {format(r.exceedsMaxStay, { days: o.visa.maxStayDays })}
          </li>
        </ul>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {compact ? (
          <a
            href={flightHref}
            target="_blank"
            rel="sponsored nofollow noopener"
            title={r.sponsored}
            // Tinted: the page's one filled button is the search form's (HIG).
            className={`${buttonClass({ variant: 'tinted' })} flex-1`}
          >
            {t.weekend.flight}
            <ExternalLink aria-hidden className="size-4" />
            <span className="sr-only"> {t.weekend.opensPartner}</span>
          </a>
        ) : (
          <Link
            href={`/${locale}/book?${new URLSearchParams({
              origin,
              destination: o.destinationCode,
              depart: o.flight.departDate,
              return: o.flight.returnDate,
              adults: String(Math.min(6, travelers)),
            })}`}
            className={`${buttonClass({ variant: 'filled' })} flex-1`}
          >
            <Ticket aria-hidden className="size-4" />
            {t.book.cta}
          </Link>
        )}
        <TripCardMenu
          locale={locale}
          label={format(t.common.moreActionsFor, { name: country.name })}
          items={menuItems}
          side={compact ? 'top' : 'bottom'}
          save={
            save && {
              ...save,
              payload: {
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
              },
            }
          }
        />
      </div>
      {compact && actions}
    </article>
  );
}

function Row({
  icon,
  label,
  detail,
  amount,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
  amount: string;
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
      <dd className="col-start-3 row-span-2 row-start-1 text-right font-bold whitespace-nowrap">
        {amount}
      </dd>
    </div>
  );
}
