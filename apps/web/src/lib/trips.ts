import 'server-only';
import { planRowText } from '@/lib/day-plan';
import { loadTripFlights, type TripFlightsView } from '@/lib/flight-alerts';
import {
  ESTIMATE_MAX_DAYS,
  countdown,
  flagEmoji,
  isoDay,
  partnerLinkTarget,
  requirementApplies,
  summarizeProgress,
  tripInputSchema,
  tripLength,
  type Countdown,
  type FieldErrors,
  type RankedEsimPlan,
  type TravelStyle,
  type TripInput,
  type VisaType,
} from '@travelapp/core';
import { parseForm } from '@travelapp/core';
import {
  alertRepo,
  billingRepo,
  getPrisma,
  insuranceRepo,
  tripRepo,
  type TripRecord,
} from '@travelapp/db';
import { alertAdvice, type AdviceResult } from '@/lib/buy-advice';
import { regionName, type Locale } from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { getChecklistView, type ChecklistView } from '@/lib/checklist';
import { getGuide } from '@/lib/country';
import { getEsimOffers } from '@/lib/esim';
import { reachableChannels } from '@/lib/notify';
import { estimateSearchHref, getTripEstimate, type EstimateView } from '@/lib/search/estimate';
import { partnerHref, todayUtc } from '@/lib/search/search';
import { getVisaRule } from '@/lib/visa';
import { tripAirportCards, type TripAirportsView } from '@/lib/airports';

export type { TripRecord };

/** Raw form / JSON fields of a trip. */
export const TRIP_FIELDS = [
  'destinationCode',
  'originAirport',
  'startDate',
  'endDate',
  'travelers',
  'style',
  'flightUrl',
  'hotelUrl',
  'savedPriceCents',
  'savedHotelCents',
  'savedCurrency',
  'notes',
] as const;

export function parseTripInput(
  raw: Partial<Record<(typeof TRIP_FIELDS)[number], unknown>>,
  opts: { create: boolean; today?: string },
): { ok: true; data: TripInput } | { ok: false; errors: FieldErrors } {
  const picked: Record<string, unknown> = {};
  for (const f of TRIP_FIELDS) picked[f] = raw[f] ?? undefined;
  return parseForm(tripInputSchema(opts.today ?? todayUtc(), { create: opts.create }), picked);
}

/** Plan limit for upcoming trips (free 3, Premium 30) and how many are used. */
export async function tripUsage(userId: string, today = todayUtc()) {
  const db = getPrisma();
  const [plan, used] = await Promise.all([
    billingRepo.entitlements(db, userId),
    tripRepo.countUpcomingTrips(db, userId, today),
  ]);
  return { used, limit: plan.maxUpcomingTrips, premium: plan.premium };
}
export type TripUsage = Awaited<ReturnType<typeof tripUsage>>;

const countryIndex = async (codes: string[]) => {
  const rows = await getPrisma()
    .country.findMany({ where: { code: { in: codes } }, select: { code: true, slug: true } })
    .catch(() => []);
  return new Map(rows.map((r) => [r.code, r.slug]));
};

/** What a list row shows (notes are never shown in the list). */
export interface TripSummary {
  id: string;
  destinationCode: string;
  name: string;
  flag: string;
  slug: string | null;
  startDate: string;
  endDate: string;
  nights: number;
  travelers: number;
  style: TravelStyle;
  countdown: Countdown;
  flightBought: boolean;
  hotelBooked: boolean;
}

const asStyle = (s: string): TravelStyle => (s === 'standard' || s === 'comfort' ? s : 'budget');

export function tripSummary(
  t: TripRecord,
  locale: Locale,
  today: string,
  slug: string | null,
): TripSummary {
  const startDate = isoDay(t.startDate);
  const endDate = isoDay(t.endDate);
  return {
    id: t.id,
    destinationCode: t.destinationCode,
    name: regionName(locale, t.destinationCode),
    flag: flagEmoji(t.destinationCode),
    slug,
    startDate,
    endDate,
    nights: tripLength(startDate, endDate).nights,
    travelers: t.travelers,
    style: asStyle(t.style),
    countdown: countdown(startDate, endDate, today),
    flightBought: t.flightBought,
    hotelBooked: t.hotelBooked,
  };
}

export async function listTripSummaries(userId: string, locale: Locale, today = todayUtc()) {
  const { upcoming, past } = await tripRepo.listTrips(getPrisma(), userId, today);
  const slugs = await countryIndex([...upcoming, ...past].map((t) => t.destinationCode));
  const view = (t: TripRecord) =>
    tripSummary(t, locale, today, slugs.get(t.destinationCode) ?? null);
  return { upcoming: upcoming.map(view), past: past.map(view) };
}

/** `/go` link for a stored partner URL (null when none or no longer allowed). */
export function tripPartnerHref(kind: 'flight' | 'hotel', destination: string, url: string | null) {
  const target = url ? partnerLinkTarget(url) : null;
  return target ? partnerHref(target.provider, kind, destination, target.url) : null;
}

export interface TripDetail extends TripSummary {
  originAirport: string;
  days: number;
  notes: string | null;
  flightHref: string | null;
  hotelHref: string | null;
  savedPriceCents: number | null;
  savedHotelCents: number | null;
  savedCurrency: string | null;
  searchHref: string;
  /** Hotels for the trip's dates and style via `/go` (from the estimate), when no link is saved. */
  hotelSearchHref: string | null;
  settings: {
    remindDeparture: boolean;
    remindPrice: boolean;
    priceEveryDays: number;
    remindChecklist: boolean;
    remindHotel: boolean;
    remindBuyAdvice: boolean;
  };
  /** "When to buy" from the hidden price watch; null while there is no watch. */
  buyAdvice: AdviceResult;
  /** The price watch is running (price update on, flight not bought, not departed). */
  priceWatchOn: boolean;
  visaType: VisaType | null;
  checklist: ChecklistView | null;
  /** Null when the eSIM provider failed (the page still renders). */
  esim: { plans: RankedEsimPlan[]; isMock: boolean } | null;
  /** Null for started / ended trips (`budgetSkipped`) or when the estimate failed. */
  estimate: EstimateView | null;
  budgetSkipped: boolean;
  hasChannel: boolean;
  /** A verified visa insurance requirement applies (the visa warning links to #insurance). */
  insuranceRequired: boolean;
  /** Airport guide picks and the published cards of the trip's airports. */
  arrivalAirport: string | null;
  transitAirports: string[];
  airports: TripAirportsView;
  /** Canlı uçuş bildirişləri: tracked flights + changes on the trip's bookings. */
  flights: TripFlightsView;
  /** Gün-gün plan row: item count and "5 yer · 4 gün" / "Planı qur". */
  plan: { count: number; text: string };
}

/** Everything the trip page and `GET /api/v1/trips/:id` show; null for another user's id. */
export async function loadTripDetail(
  user: Pick<AppUser, 'id' | 'homeAirport' | 'currency' | 'passports'>,
  id: string,
  locale: Locale,
  today = todayUtc(),
): Promise<TripDetail | null> {
  const t = await tripRepo.getTrip(getPrisma(), user.id, id);
  if (!t) return null;
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const [slugs, rule, requirement] = await Promise.all([
    countryIndex([t.destinationCode]),
    getVisaRule(passport, t.destinationCode).catch(() => null),
    insuranceRepo.publishedRequirement(getPrisma(), t.destinationCode).catch(() => null),
  ]);
  const summary = tripSummary(t, locale, today, slugs.get(t.destinationCode) ?? null);
  const { days } = tripLength(summary.startDate, summary.endDate);
  // Prices are only meaningful before departure.
  const budgetSkipped = summary.startDate < today;
  const [checklist, esim, estimate, reach, watch, airports, flights, plan] = await Promise.all([
    getChecklistView(passport, t.destinationCode, locale, user.id),
    getEsimOffers(t.destinationCode, days, user.currency),
    budgetSkipped
      ? Promise.resolve(null)
      : getGuide(t.destinationCode, locale)
          .catch(() => null)
          .then((guide) =>
            getTripEstimate({
              countryCode: t.destinationCode,
              avgDailyUsd: guide?.avgDailyBudget ?? null,
              params: {
                days: Math.min(days, ESTIMATE_MAX_DAYS),
                travelers: t.travelers,
                style: summary.style,
                startDate: summary.startDate,
              },
              user: { homeAirport: t.originAirport, currency: user.currency },
              locale,
            }),
          ),
    reachableChannels(user.id).catch(() => ({ telegram: false, push: false, email: false })),
    alertRepo.getTripWatch(getPrisma(), t.id).catch(() => null),
    tripAirportCards(t, { locale, passportCountry: passport, userCurrency: user.currency }),
    loadTripFlights(
      user.id,
      {
        id: t.id,
        startDate: summary.startDate,
        endDate: summary.endDate,
        originAirport: t.originAirport,
        destinationCode: t.destinationCode,
      },
      locale,
    ),
    planRowText(t.id, days, locale),
  ]);
  // Advice only while the ticket is still to buy (the hidden watch is checked every 3–4 days).
  const buyAdvice: AdviceResult =
    watch && !t.flightBought && !budgetSkipped
      ? await alertAdvice(watch, { checkHours: t.priceEveryDays * 24 })
      : null;
  return {
    ...summary,
    originAirport: t.originAirport,
    days,
    notes: t.notes,
    flightHref: tripPartnerHref('flight', t.destinationCode, t.flightUrl),
    hotelHref: tripPartnerHref('hotel', t.destinationCode, t.hotelUrl),
    savedPriceCents: t.savedPriceCents,
    savedHotelCents: t.savedHotelCents,
    savedCurrency: t.savedCurrency,
    searchHref: estimateSearchHref(locale, {
      origin: t.originAirport,
      startDate: summary.startDate,
      endDate: summary.endDate,
      nights: summary.nights,
      travelers: t.travelers,
    }),
    hotelSearchHref: estimate?.hotel?.href ?? null,
    settings: {
      remindDeparture: t.remindDeparture,
      remindPrice: t.remindPrice,
      priceEveryDays: t.priceEveryDays,
      remindChecklist: t.remindChecklist,
      remindHotel: t.remindHotel,
      remindBuyAdvice: t.remindBuyAdvice,
    },
    buyAdvice,
    priceWatchOn: !!watch?.active && !t.flightBought,
    visaType: rule?.type ?? null,
    checklist,
    esim,
    estimate,
    budgetSkipped,
    hasChannel: reach.telegram || reach.push || reach.email,
    insuranceRequired: requirementApplies(requirement, rule?.type ?? null),
    arrivalAirport: t.arrivalAirport,
    transitAirports: t.transitAirports,
    airports,
    flights,
    plan,
  };
}

/** Required checklist items left (for the API and the mobile progress line). */
export function checklistProgress(c: ChecklistView | null) {
  return c ? summarizeProgress(c.items, c.checked) : null;
}
