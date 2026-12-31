import { NextResponse } from 'next/server';
import { getPrisma, tripRepo } from '@travelapp/db';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { checkTripTransit, transitEnabled, tripTransitSource } from '@/lib/transit';
import { transitView } from '@/lib/transit-view';

type Ctx = RouteContext<'/api/v1/trips/[id]/transit'>;

/**
 * Tranzit row of a trip: connections from its bookings, tracked flights or picked change
 * airports, checked for the user's passport and the visas saved on the trip. 404 when the
 * trip is not the user's or the check is switched off. `held` is null until answered.
 */
export async function GET(req: Request, ctx: Ctx) {
  if (!transitEnabled()) return apiError('not_found', 404);
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const trip = await tripRepo.getTrip(getPrisma(), user.id, (await ctx.params).id);
  if (!trip) return apiError('not_found', 404);
  const locale = apiLocale(req, user.locale);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const r = await checkTripTransit(tripTransitSource(trip), passport);
  return apiJson({
    passport,
    held: r.held,
    hasConnections: r.hasConnections,
    ...transitView(locale, r.results, r.summary),
  });
}
