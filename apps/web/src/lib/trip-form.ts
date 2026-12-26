import 'server-only';
import {
  TRAVEL_STYLES,
  TRIP_MAX_NIGHTS,
  WEEKEND_DEFAULT_ORIGIN,
  addDays,
  isIataCode,
  type TravelStyle,
} from '@travelapp/core';
import type { Locale } from '@travelapp/i18n';
import type { TripFormDestination, TripFormValues } from '@/components/trips/trip-form';
import { getDestinations } from '@/lib/visa';
import type { TripAirportOptions } from '@/components/airports/trip-airport-fields';
import { destinationArrivalAirports, pickableAirports } from '@/lib/airports';

/** Published airports for the form's optional "Hava limanları" fieldset. */
export async function tripAirportOptions(
  locale: Locale,
  destinations: readonly { code: string }[],
): Promise<TripAirportOptions> {
  const [pickable, arrivalByDestination] = await Promise.all([
    pickableAirports(locale),
    destinationArrivalAirports(destinations.map((d) => d.code)).catch(() => ({})),
  ]);
  return { pickable, arrivalByDestination };
}

/** Countries for the trip form (every destination with a rule for the passport), by name. */
export async function tripFormDestinations(
  passport: string,
  locale: Locale,
): Promise<TripFormDestination[]> {
  const all = (await getDestinations(passport, locale)) ?? [];
  return all
    .map((d) => ({ code: d.code, name: d.name, flag: d.flag, slug: d.slug, type: d.type }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

const isoOr = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback;

/**
 * New-trip defaults, prefilled from `?destination=&start=&end=&travelers=&style=&origin=` links
 * (invalid values are ignored).
 */
export function newTripValues(
  sp: Record<string, string | string[] | undefined>,
  today: string,
  homeAirport: string | null,
): TripFormValues {
  const startDate = isoOr(sp.start, addDays(today, 30));
  const end = isoOr(sp.end, addDays(startDate, 4));
  const travelers = Math.min(9, Math.max(1, Number(sp.travelers) || 1));
  const style = TRAVEL_STYLES.includes(sp.style as TravelStyle)
    ? (sp.style as TravelStyle)
    : 'budget';
  return {
    destinationCode: typeof sp.destination === 'string' ? sp.destination.toUpperCase() : '',
    startDate,
    endDate: end < startDate || end > addDays(startDate, TRIP_MAX_NIGHTS) ? startDate : end,
    originAirport:
      typeof sp.origin === 'string' && isIataCode(sp.origin.toUpperCase())
        ? sp.origin.toUpperCase()
        : (homeAirport ?? WEEKEND_DEFAULT_ORIGIN),
    travelers,
    style,
  };
}
