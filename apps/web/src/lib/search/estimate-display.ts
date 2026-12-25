import type { EstimateLine, HotelTier, TravelStyle } from '@travelapp/core';
import {
  format,
  formatDate,
  formatMoney,
  getMessages,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

/** Calculator texts formatted on the server (same formatters as the rest of the page). */
export interface EstimateDisplay {
  /** "5 gün · 24 yan → 28 yan" */
  range: string;
  totalLabel: string;
  total: string;
  perPerson: string;
  flightLabel: string;
  /** Null: no price (the client shows `noPriceYet`). */
  flight: string | null;
  hotelLabel: string;
  /** Hotel name · 4★ · 4 nights (visible) and the same with stars in words (screen readers). */
  hotelDetail: string;
  hotelDetailA11y: string;
  hotel: string | null;
  dailyLabel: string;
  /** Null: no guide and no typed daily cost (the client shows `dailyNoData`). */
  daily: string | null;
}

export interface EstimateDisplayInput {
  currency: string;
  style: TravelStyle;
  factor: number;
  days: number;
  travelers: number;
  startDate: string;
  endDate: string;
  nights: number;
  flight: { totalCents: number } | null;
  hotel: { totalCents: number; name: string; stars: number | null; tier: HotelTier } | null;
  dailyCents: number | null;
  totalCents: number;
  perPersonCents: number;
  missing: EstimateLine[];
}

const STYLE_NAME: Record<TravelStyle, 'styleBudget' | 'styleStandard' | 'styleComfort'> = {
  budget: 'styleBudget',
  standard: 'styleStandard',
  comfort: 'styleComfort',
};

/** Shown instead of an amount when no line of the estimate has a price. */
export const NO_TOTAL = '—';

/** Hotel row label for the chosen style; with no hotel price it still names the style's tier. */
export function hotelLabelFor(
  c: Messages['calculator'],
  style: TravelStyle,
  tier: HotelTier | null,
): string {
  if (style === 'budget') return c.hotelCheapest;
  if (tier === 'price_position')
    return style === 'standard' ? c.hotelMidByPrice : c.hotelUpperByPrice;
  return style === 'standard' ? c.hotelMid : c.hotelUpper;
}

/** Total label naming what is left out of the sum. */
export function totalLabelFor(c: Messages['calculator'], missing: readonly EstimateLine[]): string {
  const flight = missing.includes('flight');
  const hotel = missing.includes('hotel');
  if (missing.includes('daily')) return flight || hotel ? c.totalPartial : c.totalWithoutDaily;
  if (flight && hotel) return c.totalWithoutBoth;
  if (flight) return c.totalWithoutFlight;
  if (hotel) return c.totalWithoutHotel;
  return c.total;
}

export function displayEstimate(locale: Locale, e: EstimateDisplayInput): EstimateDisplay {
  const t = getMessages(locale);
  const c = t.calculator;
  const money = (cents: number) => formatMoney(locale, cents, e.currency);
  const day = (iso: string) =>
    formatDate(locale, new Date(`${iso}T00:00:00Z`), { day: 'numeric', month: 'short' });
  const nights = plural(locale, t.search.results.nights, e.nights);
  const hotelParts = (stars: string | null) =>
    [e.hotel?.name, stars, nights].filter((p): p is string => Boolean(p)).join(' · ');
  const stars = e.hotel?.stars ?? null;
  // Nothing priced at all: a sum of nothing is not "0 ₼".
  const nothingKnown = e.flight === null && e.hotel === null && e.dailyCents === null;
  return {
    range: format(c.dateRange, {
      days: plural(locale, c.daysCount, e.days),
      start: day(e.startDate),
      end: day(e.endDate),
    }),
    totalLabel: nothingKnown ? c.total : totalLabelFor(c, e.missing),
    total: nothingKnown ? NO_TOTAL : money(e.totalCents),
    perPerson: nothingKnown
      ? c.noPriceYet
      : format(c.perPerson, { amount: money(e.perPersonCents) }),
    flightLabel: plural(locale, c.flight, e.travelers),
    flight: e.flight ? money(e.flight.totalCents) : null,
    hotelLabel: hotelLabelFor(c, e.style, e.hotel?.tier ?? null),
    hotelDetail: hotelParts(stars === null ? null : `${stars}★`),
    hotelDetailA11y: hotelParts(stars === null ? null : plural(locale, c.stars, stars)),
    hotel: e.hotel ? money(e.hotel.totalCents) : null,
    dailyLabel: format(c.daily, {
      factor: e.factor,
      style: c[STYLE_NAME[e.style]].toLocaleLowerCase(locale),
    }),
    daily: e.dailyCents === null ? null : money(e.dailyCents),
  };
}
