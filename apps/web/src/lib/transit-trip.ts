import 'server-only';
import type { HeldVisas, TransitVerdict } from '@travelapp/core';
import { getPrisma, tripRepo } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import type { AppUser } from '@/lib/auth/session';
import { checkTripTransit, transitEnabled, tripTransitSource } from '@/lib/transit';
import { transitView, type TransitView } from '@/lib/transit-view';

export interface TripTransitView {
  view: TransitView;
  held: HeldVisas | null;
}

/**
 * Trip page "Tranzit" row: null when switched off, the trip has no connections, or the check
 * failed (the rest of the page still shows).
 */
export async function loadTripTransit(
  user: AppUser,
  tripId: string,
  locale: Locale,
): Promise<TripTransitView | null> {
  if (!transitEnabled()) return null;
  try {
    const trip = await tripRepo.getTrip(getPrisma(), user.id, tripId);
    if (!trip) return null;
    const r = await checkTripTransit(
      tripTransitSource(trip),
      user.passports[0]?.countryCode ?? 'AZ',
    );
    if (!r.hasConnections || r.results.length === 0) return null;
    return { view: transitView(locale, r.results, r.summary), held: r.held };
  } catch (e) {
    console.warn('[transit] trip check failed:', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Səfərlər list chip: worst verdict per upcoming trip (only visa / ETA / conditional shown). */
export async function tripTransitVerdicts(
  user: AppUser,
  tripIds: readonly string[],
): Promise<Map<string, TransitVerdict>> {
  const out = new Map<string, TransitVerdict>();
  if (!transitEnabled() || tripIds.length === 0) return out;
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const db = getPrisma();
  await Promise.all(
    tripIds.slice(0, 30).map(async (id) => {
      try {
        const trip = await tripRepo.getTrip(db, user.id, id);
        if (!trip) return;
        const r = await checkTripTransit(tripTransitSource(trip), passport);
        if (r.summary.verdict) out.set(id, r.summary.verdict);
      } catch {
        /* list still shows */
      }
    }),
  );
  return out;
}

/**
 * Gün-gün plan travel-day lines ("IST aktarması · 2 saat 10 dəq · …") keyed by day number: the
 * outbound slice on the first day, the return on the last. Owner only (their passport decides).
 */
export async function planTravelNotes(
  user: AppUser,
  tripId: string,
  locale: Locale,
  days: readonly { day: number }[],
  isOwner: boolean,
): Promise<Record<string, string[]>> {
  const notes: Record<string, string[]> = {};
  if (!isOwner || !days.length) return notes;
  const transit = await loadTripTransit(user, tripId, locale);
  if (!transit) return notes;
  const line = getMessages(locale).transit.plan.line;
  const dayOf = (slice: number) =>
    String((slice === 0 ? days[0] : days[days.length - 1])?.day ?? '');
  for (const r of transit.view.rows)
    if (!r.skipped && r.layoverText && r.layoverMinutes !== null)
      (notes[dayOf(r.slice)] ??= []).push(
        format(line, { airport: r.airport, layover: r.layoverText, verdict: r.verdictText }),
      );
  return notes;
}
