import { NextResponse } from 'next/server';
import { travelMapPrompts } from '@/lib/travel-map/prompts';
import { REQUEST_LIMITS } from '@travelapp/core';
import { TripLimitError, billingRepo, getPrisma, tripRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { todayUtc } from '@/lib/search/search';
import { listTripSummaries, parseTripInput, tripSummary, tripUsage } from '@/lib/trips';
import { viewerPassportCheck } from '@/lib/passport';
import { tripSummaryJson, tripUsageJson } from '@/lib/trips-api';
import { airportErrorJson, parseTripAirports } from '@/lib/airports';

/** Səfərlərim: upcoming (soonest first) and past trips, with the plan usage ("2 / 3"). */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  const [{ upcoming, past }, usage, pv, prompts] = await Promise.all([
    listTripSummaries(user.id, locale),
    tripUsage(user.id),
    viewerPassportCheck(user),
    travelMapPrompts(user),
  ]);
  return apiJson({
    upcoming: upcoming.map((s) => tripSummaryJson(s, locale, pv)),
    past: past.map((s) => tripSummaryJson(s, locale, pv)),
    usage: tripUsageJson(usage),
    // Səyahət xəritəm: ended trips still waiting for "add to the map?" (empty when off).
    travelMapPrompts: [...prompts.values()],
  });
}

/**
 * `{ destinationCode, startDate, endDate, originAirport?, travelers?, style?, flightUrl?,
 * hotelUrl?, savedPriceCents?, savedHotelCents?, savedCurrency?, notes?, arrivalAirport?,
 * transitAirports? }`. Partner URLs may
 * be raw partner links or our `/go` links (AFFILIATE_HOSTS only). The same destination + dates
 * is not saved twice (200 with the existing trip). 403 `trip_limit` over the plan limit.
 */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.trips, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const today = todayUtc();
  const parsed = parseTripInput(
    { ...body, originAirport: body.originAirport ?? user.homeAirport ?? 'GYD' },
    { create: true, today },
  );
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const locale = apiLocale(req, user.locale);
  let airports: { arrivalAirport: string | null; transitAirports: string[] } | undefined;
  if ('arrivalAirport' in body || 'transitAirports' in body) {
    const picked = await parseTripAirports({
      originAirport: parsed.data.originAirport,
      destinationCode: parsed.data.destinationCode,
      arrivalAirport: body.arrivalAirport,
      transitAirports: body.transitAirports,
    });
    if (!picked.ok) return apiJson(airportErrorJson(locale, picked.errors), { status: 400 });
    airports = picked.data;
  }
  const db = getPrisma();
  const existing = (await tripRepo.savedTripKeys(db, user.id, today)).get(
    tripRepo.tripKey(parsed.data.destinationCode, parsed.data.startDate, parsed.data.endDate),
  );
  if (existing) {
    const t = await tripRepo.getTrip(db, user.id, existing);
    if (t)
      return apiJson({
        ...tripSummaryJson(tripSummary(t, locale, today, null), locale),
        existing: true,
      });
  }
  const plan = await billingRepo.entitlements(db, user.id);
  try {
    const t = await tripRepo.createTrip(db, user.id, parsed.data, {
      today,
      limit: plan.maxUpcomingTrips,
      airports,
    });
    return apiJson(tripSummaryJson(tripSummary(t, locale, today, null), locale), { status: 201 });
  } catch (error) {
    if (error instanceof TripLimitError)
      return apiJson(
        { error: 'trip_limit', limit: error.limit, premium: plan.premium },
        { status: 403 },
      );
    throw error;
  }
}
