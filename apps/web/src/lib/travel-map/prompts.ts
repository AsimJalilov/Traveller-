import 'server-only';
import { isoDay, tripSuggestions, type TripSuggestion } from '@travelapp/core';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { travelMapEnabled } from './flag';

/** Unanswered ended trips by trip id (Səfərlər list line; one per country, latest first). */
export async function travelMapPrompts(user: {
  id: string;
  passports: { countryCode: string }[];
}): Promise<Map<string, TripSuggestion>> {
  if (!travelMapEnabled()) return new Map();
  try {
    const db = getPrisma();
    const [trips, visited] = await Promise.all([
      travelMapRepo.unansweredTrips(db, user.id),
      travelMapRepo.listVisited(db, user.id),
    ]);
    const list = tripSuggestions(
      trips,
      new Set(visited.map((v) => v.code)),
      isoDay(new Date()),
      user.passports[0]?.countryCode ?? null,
    );
    return new Map(list.map((s) => [s.tripId, s]));
  } catch (e) {
    console.error('[travel-map] prompts failed', (e as Error).message);
    return new Map();
  }
}
