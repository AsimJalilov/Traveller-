import { NextResponse } from 'next/server';
import {
  REQUEST_LIMITS,
  TRIP_SETTING_KEYS,
  deserializeHeldVisas,
  parseHeldVisasInput,
  tripNotesSchema,
  tripSettingsSchema,
} from '@travelapp/core';
import { TripLimitError, billingRepo, getPrisma, tripRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';
import { todayUtc } from '@/lib/search/search';
import { TRIP_FIELDS, loadTripDetail, parseTripInput } from '@/lib/trips';
import { viewerPassportCheck } from '@/lib/passport';
import { tripDetailJson } from '@/lib/trips-api';
import { loadTripTransit } from '@/lib/transit-trip';
import { transitChipText } from '@/lib/transit-view';
import { airportErrorJson, parseTripAirports } from '@/lib/airports';

type Ctx = RouteContext<'/api/v1/trips/[id]'>;

/** The trip page: countdown, partner links, visa + checklist ticks, eSIM, estimate, switches. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  const d = await loadTripDetail(user, (await ctx.params).id, locale);
  if (!d) return apiError('not_found', 404);
  // Tranzit row (only when the trip has connections): worst verdict; details at …/transit.
  const tr = d.countdown.kind === 'ended' ? null : await loadTripTransit(user, d.id, locale);
  return apiJson({
    ...tripDetailJson(d, locale, await viewerPassportCheck(user)),
    transit: tr
      ? {
          verdict: tr.view.verdict,
          verdictText: tr.view.verdictText,
          chip: transitChipText(locale, tr.view.verdict),
          airports: tr.view.airports,
          needsAck: tr.view.needsAck,
        }
      : null,
  });
}

const EDIT_FIELDS = TRIP_FIELDS.filter((f) => f !== 'notes');

/**
 * Switches (`flightBought`, `hotelBooked`, `remindDeparture`, `remindPrice`, `priceEveryDays`
 * 3|4, `remindChecklist`, `remindHotel`, `remindBuyAdvice` — any plan), `notes` (≤ 1000, encrypted), and/or trip fields
 * (destinationCode, dates, originAirport, travelers, style), and/or airport picks
 * (`arrivalAirport` of the arrival city or null, `transitAirports` 0–2 known codes, not the
 * departure or arrival; 400 `fields: ["transitAirports"]` otherwise), `transitHeldVisas`
 * (`{ visas, residence, none }` or null; 400 `held_visas_invalid`). Switches / notes only:
 * returns the switches and notes; with trip fields or picks: the full trip as `GET` returns it.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.trips, `user:${user.id}`)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const { id } = await ctx.params;
  const db = getPrisma();
  const current = await tripRepo.getTrip(db, user.id, id);
  if (!current) return apiError('not_found', 404);

  const settings: Record<string, unknown> = {};
  for (const k of TRIP_SETTING_KEYS) if (k in body) settings[k] = body[k];
  const settingsParsed = tripSettingsSchema.safeParse(settings);
  if (!settingsParsed.success) return apiError('invalid', 400);
  const notes = 'notes' in body ? tripNotesSchema.safeParse(body.notes) : null;
  if (notes && !notes.success)
    return apiJson({ error: 'invalid', errors: { notes: 'notes_too_long' } }, { status: 400 });

  // Tranzit: the visas / residence permits the traveller holds (country codes only, encrypted).
  const heldSent = 'transitHeldVisas' in body;
  const held =
    heldSent && body.transitHeldVisas !== null ? parseHeldVisasInput(body.transitHeldVisas) : null;
  if (heldSent && body.transitHeldVisas !== null && !held)
    return apiJson({ error: 'held_visas_invalid' }, { status: 400 });

  const edit = EDIT_FIELDS.some((f) => f in body);
  // Airport guide picks: 0–2 change airports and an optional arrival airport (IATA codes only).
  const airportsSent = 'arrivalAirport' in body || 'transitAirports' in body;
  let airports: { arrivalAirport: string | null; transitAirports: string[] } | undefined;
  if (airportsSent) {
    const picked = await parseTripAirports({
      originAirport:
        typeof body.originAirport === 'string' ? body.originAirport : current.originAirport,
      destinationCode:
        typeof body.destinationCode === 'string'
          ? body.destinationCode.toUpperCase()
          : current.destinationCode,
      arrivalAirport: 'arrivalAirport' in body ? body.arrivalAirport : current.arrivalAirport,
      transitAirports: 'transitAirports' in body ? body.transitAirports : current.transitAirports,
    });
    if (!picked.ok)
      return apiJson(airportErrorJson(apiLocale(req, user.locale), picked.errors), {
        status: 400,
      });
    airports = picked.data;
  }
  if (edit) {
    const parsed = parseTripInput(
      {
        destinationCode: current.destinationCode,
        originAirport: current.originAirport,
        startDate: current.startDate.toISOString().slice(0, 10),
        endDate: current.endDate.toISOString().slice(0, 10),
        travelers: current.travelers,
        style: current.style,
        flightUrl: current.flightUrl,
        hotelUrl: current.hotelUrl,
        savedPriceCents: current.savedPriceCents,
        savedHotelCents: current.savedHotelCents,
        savedCurrency: current.savedCurrency,
        notes: notes?.success ? notes.data : current.notes,
        ...Object.fromEntries(EDIT_FIELDS.filter((f) => f in body).map((f) => [f, body[f]])),
      },
      { create: false },
    );
    if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
    const plan = await billingRepo.entitlements(db, user.id);
    try {
      await tripRepo.updateTrip(db, user.id, id, parsed.data, {
        today: todayUtc(),
        limit: plan.maxUpcomingTrips,
        airports,
      });
    } catch (error) {
      if (error instanceof TripLimitError)
        return apiJson(
          { error: 'trip_limit', limit: error.limit, premium: plan.premium },
          { status: 403 },
        );
      throw error;
    }
  } else {
    if (notes?.success) await tripRepo.setTripNotes(db, user.id, id, notes.data);
    if (airports) await tripRepo.setTripAirports(db, user.id, id, airports);
  }
  if (Object.keys(settingsParsed.data).length > 0)
    await tripRepo.updateTripSettings(db, user.id, id, settingsParsed.data);
  if (heldSent) await tripRepo.setTripHeldVisas(db, user.id, id, held);

  if (!edit && !airports) {
    // Switches and notes: a small answer, so toggles stay fast (no prices are loaded).
    const t = await tripRepo.getTrip(db, user.id, id);
    if (!t) return apiError('not_found', 404);
    return apiJson({
      id: t.id,
      flightBought: t.flightBought,
      hotelBooked: t.hotelBooked,
      remindDeparture: t.remindDeparture,
      remindPrice: t.remindPrice,
      priceEveryDays: t.priceEveryDays,
      remindChecklist: t.remindChecklist,
      remindHotel: t.remindHotel,
      remindBuyAdvice: t.remindBuyAdvice,
      notes: t.notes,
      transitHeldVisas: deserializeHeldVisas(t.transitHeldVisas),
    });
  }
  const locale = apiLocale(req, user.locale);
  const d = await loadTripDetail(user, id, locale);
  return d
    ? apiJson(tripDetailJson(d, locale, await viewerPassportCheck(user)))
    : apiError('not_found', 404);
}

/** Deletes the trip with its reminders and hidden price watch. */
export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const ok = await tripRepo.deleteTrip(getPrisma(), user.id, (await ctx.params).id);
  return ok ? new NextResponse(null, { status: 204 }) : apiError('not_found', 404);
}
