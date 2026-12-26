import Link from 'next/link';
import { ArrowLeftRight, BellRing, CalendarDays, PauseCircle, Plane, Target } from 'lucide-react';
import { flagEmoji, type BuyAdviceState, type PriceTrend, type VisaType } from '@travelapp/core';
import { BuyAdviceBadge } from './buy-advice';
import { findAirport } from '@travelapp/core/compensation';
import {
  format,
  formatDate,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

/** Dark backdrops picked per destination, so cards stay apart in a list. */
const BACKDROPS = [
  'from-[#0b2545] via-[#13315c] to-[#1d4e89]',
  'from-[#123c3a] via-[#145c55] to-[#1b7f73]',
  'from-[#2b1846] via-[#45216e] to-[#5b3a99]',
  'from-[#3a1d14] via-[#6b2f1d] to-[#9a4a26]',
  'from-[#1b2a3a] via-[#2c4157] to-[#3f5d7a]',
];

const VISA_STYLE: Record<VisaType, string> = {
  visa_free: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  visa_on_arrival: 'bg-sky-50 text-sky-800 ring-sky-300',
  evisa: 'bg-indigo-50 text-indigo-800 ring-indigo-300',
  eta: 'bg-violet-50 text-violet-800 ring-violet-300',
  visa_required: 'bg-rose-50 text-rose-800 ring-rose-300',
};

export interface DealCardData {
  id: string;
  origin: string;
  destination: string;
  countryCode: string | null;
  nights: number;
  active: boolean;
  /** Prices already in the display currency, formatted. */
  price: string | null;
  typical: string | null;
  target: string;
  reached: boolean;
  trend: PriceTrend | null;
  /** Departure date of the cheapest option at the latest check. */
  departDate: Date | null;
  visa: VisaType | null;
  /** "When to buy" badge + first reason; null when there is nothing to show. */
  advice: { state: BuyAdviceState; label: string; reason: string } | null;
}

function backdrop(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BACKDROPS[h % BACKDROPS.length] ?? '';
}

export function DealCard({ t, locale, d }: { t: Messages; locale: Locale; d: DealCardData }) {
  const deal = t.alerts.deal;
  const originCountry = findAirport(d.origin)?.country;
  const destCountry = d.countryCode ?? findAirport(d.destination)?.country ?? null;
  const place = (c: string | null | undefined, iata: string) => (c ? regionName(locale, c) : iata);
  const trendText = !d.trend
    ? null
    : d.trend.direction === 'down'
      ? format(deal.below, { percent: Math.abs(d.trend.percent) })
      : d.trend.direction === 'up'
        ? format(deal.above, { percent: d.trend.percent })
        : deal.same;
  const label = format(deal.aria, {
    route: format(t.alerts.list.route, {
      origin: d.origin,
      destination: place(destCountry, d.destination),
    }),
    price: d.price ?? t.alerts.list.noPrice,
    trend: trendText ?? '',
    visa: d.visa ? t.visaType[d.visa] : '',
    advice: d.advice
      ? `${d.advice.label}: ${d.advice.reason.replace(/\.$/, '')}${d.active ? '' : ` · ${t.buyAdvice.paused}`}`
      : '',
  });

  return (
    <Link
      href={`/${locale}/alerts/${d.id}`}
      aria-label={label}
      className={`group relative block overflow-hidden rounded-[1.75rem] bg-gradient-to-br ${backdrop(d.destination)} p-5 text-white shadow-lift ring-1 ring-black/10 transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${d.active ? '' : 'opacity-75 saturate-50'}`}
    >
      {/* big faded flag as the "photo" */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-6 -top-6 select-none text-[9rem] leading-none opacity-20 blur-[1px]"
      >
        {destCountry ? flagEmoji(destCountry) : '✈️'}
      </span>
      {/* ticket notches */}
      <span
        aria-hidden
        className="absolute left-0 top-[58%] size-5 -translate-x-1/2 rounded-full bg-ink-50"
      />
      <span
        aria-hidden
        className="absolute right-0 top-[58%] size-5 translate-x-1/2 rounded-full bg-ink-50"
      />

      <div aria-hidden className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/95 text-brand-600">
            <Plane className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {!d.active
                ? t.alerts.list.paused
                : d.reached
                  ? t.alerts.list.reached
                  : t.alerts.list.active}
            </p>
            <p className="flex items-center gap-1 text-xs text-white/75">
              <Target className="size-3.5" />
              {format(deal.target, { amount: d.target })}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {d.trend && d.trend.direction !== 'flat' && (
            <span
              className={`rounded-full bg-white px-2.5 py-1 text-sm font-bold ${d.trend.direction === 'down' ? 'text-emerald-700' : 'text-rose-700'}`}
            >
              {d.trend.percent > 0 ? `+${d.trend.percent}%` : `−${Math.abs(d.trend.percent)}%`}
            </span>
          )}
          <span className="grid size-10 place-items-center rounded-full bg-white text-ink-900">
            {d.active ? <BellRing className="size-5" /> : <PauseCircle className="size-5" />}
          </span>
        </div>
      </div>

      <div aria-hidden className="relative mt-6 grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <div>
          <p className="text-3xl font-extrabold tracking-tight">{d.origin}</p>
          <p className="max-w-28 truncate text-sm text-white/80">
            {place(originCountry, d.origin)}
          </p>
        </div>
        <div className="relative flex items-center">
          <span className="size-2.5 rounded-full bg-white" />
          <span className="h-px flex-1 border-t-2 border-dotted border-white/70" />
          <span className="grid size-9 place-items-center rounded-full bg-white text-brand-600 shadow">
            <Plane className="size-4.5" />
          </span>
          <span className="h-px flex-1 border-t-2 border-dotted border-white/70" />
          <span className="size-2.5 rounded-full border-2 border-white" />
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1.5 text-3xl font-extrabold tracking-tight">
            {destCountry && <span className="text-2xl">{flagEmoji(destCountry)}</span>}
            {d.destination}
          </p>
          <p className="max-w-32 truncate text-sm text-white/80">
            {place(destCountry, d.destination)}
          </p>
        </div>
      </div>

      <div aria-hidden className="relative mt-5 flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          {d.departDate && (
            <p className="flex items-center gap-1.5 font-semibold">
              <CalendarDays className="size-4" />
              {formatDate(locale, d.departDate, { day: 'numeric', month: 'short' })}
              <span className="text-xs font-normal text-white/70">{deal.cheapest}</span>
            </p>
          )}
          <p className="flex items-center gap-1.5 text-sm text-white/85">
            <ArrowLeftRight className="size-4" />
            {format(deal.roundTrip, {
              nights: plural(locale, t.alerts.form.nightsCount, d.nights),
            })}
          </p>
          {d.visa && (
            <span
              className={`w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${VISA_STYLE[d.visa]}`}
            >
              {t.visaType[d.visa]}
            </span>
          )}
          {d.advice && (
            <div className="mt-1 flex flex-col gap-1" data-testid="deal-advice">
              <span className="flex flex-wrap items-center gap-1.5">
                <BuyAdviceBadge state={d.advice.state} label={d.advice.label} chip />
                {!d.active && <span className="text-xs text-white/80">· {t.buyAdvice.paused}</span>}
              </span>
              <span className="line-clamp-2 text-sm text-white/85">{d.advice.reason}</span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`rounded-2xl px-4 py-2 text-2xl font-extrabold tracking-tight text-ink-900 ${d.reached ? 'bg-emerald-300' : 'bg-amber-300'}`}
          >
            {d.price ? `≈ ${d.price}` : t.alerts.list.noPrice}
          </span>
          {d.typical && (
            <span className="text-sm text-white/80">
              {format(deal.usually, { amount: d.typical })}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
