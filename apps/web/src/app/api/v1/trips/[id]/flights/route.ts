import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, isoDay } from '@travelapp/core';
import { getPrisma, tripRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import {
  addTripFlight,
  flightAlertsOn,
  loadTripFlights,
  tripFlightsJson,
} from '@/lib/flight-alerts';
import { withinLimit } from '@/lib/rate-limit';

type Ctx = RouteContext<'/api/v1/trips/[id]/flights'>;

/** Tracked flights of the trip with ready-made texts, plus airline changes on its bookings. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!flightAlertsOn()) return apiError('disabled', 404);
  const trip = await tripRepo.getTrip(getPrisma(), user.id, (await ctx.params).id);
  if (!trip) return apiError('not_found', 404);
  const v = await loadTripFlights(
    user.id,
    {
      id: trip.id,
      startDate: isoDay(trip.startDate),
      endDate: isoDay(trip.endDate),
      originAirport: trip.originAirport,
      destinationCode: trip.destinationCode,
    },
    apiLocale(req, user.locale),
  );
  return apiJson(tripFlightsJson(v));
}

/**
 * `{ flightNumber, date (local departure day, trip start − 1 … end + 1), delayThreshold? 15|30|60 }`
 * → 201 with the flight; 400 `invalid` + `errors`, 409 `duplicate`, 403 `flight_limit` + `limit`.
 */
export async function POST(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const r = await addTripFlight(user.id, (await ctx.params).id, body, apiLocale(req, user.locale));
  if (r.ok) return apiJson({ flight: r.flight }, { status: 201 });
  return apiJson(
    {
      error: r.error,
      ...(r.errors ? { errors: r.errors } : {}),
      ...(r.limit ? { limit: r.limit } : {}),
    },
    { status: r.status },
  );
}
