import Link from 'next/link';
import { ChevronRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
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
  /** Latest price minus the usual one, signed ("−45 ₼"); null without a trend. */
  change: string | null;
  target: string;
  reached: boolean;
  trend: PriceTrend | null;
  /** Departure date of the cheapest option at the latest check. */
  departDate: Date | null;
  visa: VisaType | null;
  /** "When to buy" badge + first reason; null when there is nothing to show. */
  advice: { state: BuyAdviceState; label: string; reason: string } | null;
}

/**
 * Rise / drop vs the usual price (owner design): arrow + sign + amount + percent; a drop is
 * green, a rise red, never colour alone. Same rule as the alert notifications.
 */
export function PriceMove({
  trend,
  change,
  className = '',
}: {
  trend: PriceTrend;
  change: string | null;
  className?: string;
}) {
  const Icon =
    trend.direction === 'down' ? TrendingDown : trend.direction === 'up' ? TrendingUp : Minus;
  const tone =
    trend.direction === 'down'
      ? 'text-emerald-700'
      : trend.direction === 'up'
        ? 'text-rose-700'
        : 'text-secondary-label';
  const pct =
    trend.percent > 0
      ? `+${trend.percent}%`
      : trend.percent < 0
        ? `−${Math.abs(trend.percent)}%`
        : '0%';
  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold tabular-nums ${tone} ${className}`}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {change ? `${change} · ${pct}` : pct}
    </span>
  );
}

/** One price alert as a plain list row (HIG lists): route, dates, status once, price + move. */
export function DealCard({ t, locale, d }: { t: Messages; locale: Locale; d: DealCardData }) {
  const deal = t.alerts.deal;
  const destCountry = d.countryCode ?? findAirport(d.destination)?.country ?? null;
  const place = (c: string | null | undefined, iata: string) => (c ? regionName(locale, c) : iata);
  const trendText = !d.trend
    ? null
    : d.trend.direction === 'down'
      ? format(deal.below, { percent: Math.abs(d.trend.percent) })
      : d.trend.direction === 'up'
        ? format(deal.above, { percent: d.trend.percent })
        : deal.same;
  const route = format(t.alerts.list.route, {
    origin: d.origin,
    destination: place(destCountry, d.destination),
  });
  const label = format(deal.aria, {
    route,
    price: d.price ?? t.alerts.list.noPrice,
    trend: trendText ? `${trendText}${d.change ? ` (${d.change})` : ''}` : '',
    visa: d.visa ? t.visaType[d.visa] : '',
    advice: d.advice
      ? `${d.advice.label}: ${d.advice.reason.replace(/\.$/, '')}${d.active ? '' : ` · ${t.buyAdvice.paused}`}`
      : '',
  });
  const status = !d.active ? t.alerts.list.paused : d.reached ? t.alerts.list.reached : null;
  const facts = [
    d.departDate ? formatDate(locale, d.departDate, { day: 'numeric', month: 'short' }) : null,
    format(deal.roundTrip, { nights: plural(locale, t.alerts.form.nightsCount, d.nights) }),
    d.visa ? t.visaType[d.visa] : null,
  ].filter(Boolean);

  return (
    <Link
      href={`/${locale}/alerts/${d.id}`}
      aria-label={label}
      className="flex min-h-11 items-start gap-3 px-4 py-3 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
    >
      <span aria-hidden className="pt-0.5 text-3xl leading-none">
        {destCountry ? flagEmoji(destCountry) : '✈️'}
      </span>
      <span aria-hidden className="min-w-0 flex-1">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 text-headline">{route}</span>
          <span className="shrink-0 text-headline tabular-nums">
            {d.price ? `≈ ${d.price}` : t.alerts.list.noPrice}
          </span>
        </span>
        <span className="block text-subhead text-secondary-label">{facts.join(' · ')}</span>
        {(d.trend || d.typical) && (
          <span className="flex flex-wrap items-center gap-x-2 text-footnote text-secondary-label">
            {d.trend && d.trend.direction !== 'flat' && (
              <PriceMove trend={d.trend} change={d.change} />
            )}
            {d.typical && <span>{format(deal.usually, { amount: d.typical })}</span>}
          </span>
        )}
        <span className="block text-footnote text-secondary-label">
          {status && (
            <span
              className={`mr-1.5 font-semibold ${d.reached && d.active ? 'text-emerald-700' : 'text-ink-700'}`}
            >
              {status} ·
            </span>
          )}
          {format(deal.target, { amount: d.target })}
        </span>
        {d.advice && (
          <span className="mt-1.5 flex flex-col gap-0.5" data-testid="deal-advice">
            <BuyAdviceBadge state={d.advice.state} label={d.advice.label} />
            <span className="line-clamp-2 text-footnote text-secondary-label">
              {d.advice.reason}
            </span>
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="mt-1 size-5 shrink-0 self-center text-ink-500" />
    </Link>
  );
}
