import { z } from 'zod';
import type { Entitlements } from '../billing/plans';
import { AFFILIATE_HOSTS } from '../travel/affiliate';
import { IATA_CODE } from '../travel/airports';
import { MAX_TRAVELERS } from '../travel/budget-search';
import { TRAVEL_STYLES } from '../travel/estimate';
import { nightsBetween } from '../travel/money';

/** "Səfərlərim": one private page per trip. */
export const TRIP_MAX_NIGHTS = 30;
export const TRIP_NOTES_MAX = 1000;
export const TRIP_MAX_TRAVELERS = MAX_TRAVELERS;
/** Price update every N days while the flight is not bought (owner: 3 or 4, default 3). */
export const TRIP_PRICE_DAYS = [3, 4] as const;
export type TripPriceDays = (typeof TRIP_PRICE_DAYS)[number];
export const TRIP_DEFAULT_PRICE_DAYS: TripPriceDays = 3;

export const TRIP_ERROR_CODES = [
  'destination_invalid',
  'origin_invalid',
  'date_invalid',
  'date_in_past',
  'end_before_start',
  'too_long',
  'travelers_invalid',
  'style_invalid',
  'url_invalid',
  'price_invalid',
  'currency_invalid',
  'notes_too_long',
  'price_days_invalid',
] as const;
export type TripErrorCode = (typeof TRIP_ERROR_CODES)[number];

/**
 * A partner URL we may store for a trip, as `{ provider, url }`. Accepts the raw partner URL or
 * one of our own `/go?p=…&u=…` links (what cards and the API hand out). Only https URLs whose
 * host is in `AFFILIATE_HOSTS` pass; anything else is null.
 */
export function partnerLinkTarget(raw: string): { provider: string; url: string } | null {
  let url: URL;
  try {
    url = new URL(raw, 'https://travelapp.invalid');
  } catch {
    return null;
  }
  if (url.pathname === '/go' && url.searchParams.has('u')) {
    const inner = url.searchParams.get('u') ?? '';
    return inner.includes('/go?') ? null : partnerLinkTarget(inner);
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  for (const [provider, hosts] of Object.entries(AFFILIATE_HOSTS))
    if (hosts.includes(url.hostname)) return { provider, url: url.toString() };
  return null;
}

const isoDate = z.iso.date('date_invalid');

const optionalUrl = z
  .string({ error: 'url_invalid' })
  .nullish()
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : null))
  .refine((v) => v === null || (v.length <= 2000 && partnerLinkTarget(v) !== null), 'url_invalid')
  .transform((v) => (v === null ? null : (partnerLinkTarget(v)?.url ?? null)));

const optionalCents = z
  .union([z.number(), z.string()], { error: 'price_invalid' })
  .nullish()
  .transform((v) => (v === '' || v == null ? null : Number(v)))
  .refine((v) => v == null || (Number.isInteger(v) && v >= 0 && v <= 100_000_000), 'price_invalid');

/** Notes are optional; empty means none. Max 1 000 characters (stored encrypted). */
export const tripNotesSchema = z
  .string({ error: 'notes_too_long' })
  .nullish()
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))
  .refine((v) => [...v].length <= TRIP_NOTES_MAX, 'notes_too_long')
  .transform((v) => (v === '' ? null : v));

/**
 * Trip fields for create and edit. `today` is the server's UTC date; on create the start date
 * must be today or later (an edit may keep a start date that has passed).
 */
export function tripInputSchema(today: string, opts: { create: boolean } = { create: true }) {
  return z
    .object({
      destinationCode: z
        .string({ error: 'destination_invalid' })
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{2}$/, 'destination_invalid'),
      originAirport: z
        .string({ error: 'origin_invalid' })
        .trim()
        .toUpperCase()
        .regex(IATA_CODE, 'origin_invalid'),
      startDate: isoDate.refine((d) => !opts.create || d >= today, 'date_in_past'),
      endDate: isoDate,
      travelers: z.coerce
        .number({ error: 'travelers_invalid' })
        .int('travelers_invalid')
        .min(1, 'travelers_invalid')
        .max(TRIP_MAX_TRAVELERS, 'travelers_invalid')
        .default(1),
      style: z.enum(TRAVEL_STYLES, { error: 'style_invalid' }).default('budget'),
      flightUrl: optionalUrl,
      hotelUrl: optionalUrl,
      savedPriceCents: optionalCents,
      savedHotelCents: optionalCents,
      savedCurrency: z
        .string({ error: 'currency_invalid' })
        .nullish()
        .transform((v) => (typeof v === 'string' && v.trim() ? v.trim().toUpperCase() : null))
        .refine((v) => v === null || /^[A-Z]{3}$/.test(v), 'currency_invalid'),
      notes: tripNotesSchema,
    })
    .superRefine((v, ctx) => {
      if (v.endDate < v.startDate)
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'end_before_start' });
      else if (nightsBetween(v.startDate, v.endDate) > TRIP_MAX_NIGHTS)
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'too_long' });
    });
}
export type TripInput = z.output<ReturnType<typeof tripInputSchema>>;

/** Switches on the trip page (each saves on its own). */
export const tripSettingsSchema = z
  .object({
    flightBought: z.boolean(),
    hotelBooked: z.boolean(),
    remindDeparture: z.boolean(),
    remindPrice: z.boolean(),
    priceEveryDays: z
      .number({ error: 'price_days_invalid' })
      .refine((v) => (TRIP_PRICE_DAYS as readonly number[]).includes(v), 'price_days_invalid'),
    remindChecklist: z.boolean(),
    remindHotel: z.boolean(),
    remindBuyAdvice: z.boolean(),
  })
  .partial()
  .strict();
export type TripSettings = z.output<typeof tripSettingsSchema>;
export const TRIP_SETTING_KEYS = [
  'flightBought',
  'hotelBooked',
  'remindDeparture',
  'remindPrice',
  'priceEveryDays',
  'remindChecklist',
  'remindHotel',
  'remindBuyAdvice',
] as const satisfies readonly (keyof TripSettings)[];

export type Countdown =
  { kind: 'upcoming'; days: number } | { kind: 'today' } | { kind: 'ongoing' } | { kind: 'ended' };

/** Days to go before the start (ISO dates, UTC), "today" on the start day, then ongoing / ended. */
export function countdown(startDate: string, endDate: string, today: string): Countdown {
  if (today < startDate) return { kind: 'upcoming', days: nightsBetween(today, startDate) };
  if (today === startDate) return { kind: 'today' };
  if (today <= endDate) return { kind: 'ongoing' };
  return { kind: 'ended' };
}

/** A trip is upcoming (counts toward the plan limit) until its last day has passed. */
export const isUpcomingTrip = (endDate: string, today: string) => endDate >= today;

/** Nights and days of a trip (a day trip has 0 nights and 1 day). */
export function tripLength(startDate: string, endDate: string) {
  const nights = Math.max(0, nightsBetween(startDate, endDate));
  return { nights, days: nights + 1 };
}

/** Upcoming trips a plan allows at the same time; past trips never count. */
export const maxUpcomingTrips = (plan: Pick<Entitlements, 'maxUpcomingTrips'>) =>
  plan.maxUpcomingTrips;

export function canAddUpcomingTrip(
  upcomingCount: number,
  plan: Pick<Entitlements, 'maxUpcomingTrips'>,
) {
  return upcomingCount < plan.maxUpcomingTrips;
}

/** ISO date (UTC) of a `@db.Date` value. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
