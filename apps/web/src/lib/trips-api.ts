import 'server-only';
import { DESTINATION_AIRPORTS, nearestCalendarNights } from '@travelapp/core';
import { formatMoney, getMessages, plural, type Locale } from '@travelapp/i18n';
import { countdownText, tripRange } from '@/components/trips/trip-ui';
import { partnerHref } from '@/lib/search/search';
import { siteUrl } from '@/lib/seo';
import { buyAdviceJson } from '@/lib/buy-advice';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { publicRule, tripCheckJson, type PassportContext } from '@/lib/passport';
import { checklistProgress, type TripDetail, type TripSummary, type TripUsage } from '@/lib/trips';

/** Texts for the phone app, formatted here (Hermes lacks some az formats). */
function displayOf(s: TripSummary, locale: Locale) {
  const t = getMessages(locale);
  return {
    range: tripRange(locale, s.startDate, s.endDate),
    nights: plural(locale, t.search.results.nights, s.nights),
    travelers: plural(locale, t.trips.travelers, s.travelers),
    countdown: countdownText(t.trips, locale, s.countdown),
  };
}

/** With the viewer's passport context, the trip's passport check is added (owner only). */
export function tripSummaryJson(s: TripSummary, locale: Locale, passport?: PassportContext) {
  return {
    ...s,
    display: displayOf(s, locale),
    ...(passport
      ? {
          passportCheck: {
            ...tripCheckJson(passport.tripCheck(s)),
            expiresOn: passport.expiresOn,
            rule: publicRule(passport.rule(s.destinationCode)),
          },
        }
      : {}),
  };
}

export function tripUsageJson(u: TripUsage) {
  return { used: u.used, limit: u.limit, premium: u.premium, full: u.used >= u.limit };
}

/** `GET /api/v1/trips/:id`: the trip page's data with absolute partner links. */
export function tripDetailJson(d: TripDetail, locale: Locale, passport?: PassportContext) {
  const site = siteUrl();
  const abs = (href: string | null) => (href ? site + href : null);
  const money = (c: number | null) =>
    c !== null && d.savedCurrency ? formatMoney(locale, c, d.savedCurrency) : null;
  const e = d.estimate;
  return {
    ...tripSummaryJson(d, locale, passport),
    originAirport: d.originAirport,
    days: d.days,
    notes: d.notes,
    flightBought: d.flightBought,
    hotelBooked: d.hotelBooked,
    ...d.settings,
    // "When to buy" while the flight is not bought (null: no watch, bought, or departed).
    buyAdvice: buyAdviceJson(locale, d.buyAdvice),
    buyAdviceError: d.buyAdvice === 'error',
    priceWatchOn: d.priceWatchOn,
    // "Ən ucuz vaxt" link while the flight is not bought (null when off or no airport).
    bestTime: bestTimeQueryOf(d),
    flightUrl: abs(d.flightHref),
    hotelUrl: abs(d.hotelHref),
    hotelSearchUrl: abs(d.hotelSearchHref),
    savedPriceCents: d.savedPriceCents,
    savedHotelCents: d.savedHotelCents,
    savedCurrency: d.savedCurrency,
    savedFlightText: money(d.savedPriceCents),
    savedHotelText: money(d.savedHotelCents),
    searchHref: site + d.searchHref,
    visa: { type: d.visaType, visaFree: d.visaType === 'visa_free' },
    checklist: d.checklist
      ? {
          id: d.checklist.id,
          slug: d.checklist.slug,
          items: d.checklist.items,
          checked: d.checklist.checked,
          progress: checklistProgress(d.checklist),
        }
      : null,
    esim: d.esim
      ? {
          isMock: d.esim.isMock,
          plans: d.esim.plans.map((p) => ({
            id: p.id,
            dataGb: p.dataGb,
            validityDays: p.validityDays,
            priceCents: p.priceCents,
            currency: p.currency,
            price: formatMoney(locale, p.priceCents, p.currency),
            bestValue: p.bestValue,
            href: site + partnerHref(p.provider, 'esim', d.destinationCode, p.bookingUrl),
          })),
        }
      : null,
    budgetSkipped: d.budgetSkipped,
    estimate: e
      ? {
          ...e,
          estimate: true,
          flight: e.flight ? { ...e.flight, href: site + e.flight.href } : null,
          hotel: e.hotel ? { ...e.hotel, href: site + e.hotel.href } : null,
          searchHref: site + e.searchHref,
        }
      : null,
    hasChannel: d.hasChannel,
    insuranceRequired: d.insuranceRequired,
    // Airport guide: published cards only (no verification fields), user picks.
    arrivalAirport: d.arrivalAirport,
    transitAirports: d.transitAirports,
    airports: d.airports.cards,
    transitPickable: d.airports.transitPickable,
    arrivalChoice: d.airports.arrivalChoice,
    arrivalOptions: d.airports.arrivalOptions,
    airportsError: d.airports.error,
    // Canlı uçuş bildirişləri: the row's summary; the list is GET /api/v1/trips/:id/flights.
    flightAlerts: {
      enabled: d.flights.enabled,
      count: d.flights.count,
      headline: d.flights.headline,
      attention: d.flights.attention,
    },
    // Gün-gün plan row; the plan is GET /api/v1/trips/:id/plan.
    plan: d.plan,
  };
}

function bestTimeQueryOf(d: TripDetail) {
  const to = DESTINATION_AIRPORTS[d.destinationCode];
  if (!bestTimeEnabled() || !to || to === d.originAirport || d.flightBought) return null;
  return {
    to,
    from: d.originAirport,
    nights: nearestCalendarNights(d.nights),
    travellers: Math.min(6, d.travelers),
    style: d.style,
  };
}
