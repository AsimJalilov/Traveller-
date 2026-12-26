'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  REQUEST_LIMITS,
  addDays,
  tripNotesSchema,
  tripSettingsSchema,
  type FieldErrors,
  type TripInput,
  type TripSettings,
} from '@travelapp/core';
import { TripLimitError, billingRepo, getPrisma, tripRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';
import { TRIP_FIELDS, parseTripInput } from '@/lib/trips';
import { parseTripAirports } from '@/lib/airports';

export type TripFormState = {
  errors?: FieldErrors;
  /** Set when the plan's upcoming-trip limit was reached. */
  limit?: { n: number; premium: boolean };
} | null;

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

async function userOrRedirect(locale: string, next = '/trips') {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${next}`)}`);
  return user;
}

const allowed = (userId: string) => withinLimit(REQUEST_LIMITS.trips, `user:${userId}`);

function formFields(form: FormData) {
  const raw: Record<string, unknown> = {};
  for (const f of TRIP_FIELDS) {
    const v = form.get(f);
    if (typeof v === 'string') raw[f] = v;
  }
  return raw;
}

/**
 * Airport picks from the form's "Hava limanları" fieldset (absent when no airport is published:
 * then the stored picks are kept).
 */
async function formAirports(
  form: FormData,
  trip: Pick<TripInput, 'originAirport' | 'destinationCode'>,
) {
  if (form.get('airportsField') !== '1') return { ok: true as const, data: undefined };
  const picked = await parseTripAirports({
    originAirport: trip.originAirport,
    destinationCode: trip.destinationCode,
    arrivalAirport: form.get('arrivalAirport'),
    transitAirports: form
      .getAll('transitAirports')
      .filter((v): v is string => typeof v === 'string' && v !== ''),
  });
  return picked;
}

export async function createTripAction(
  _prev: TripFormState,
  form: FormData,
): Promise<TripFormState> {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale, '/trips/new');
  if (!(await allowed(user.id))) return { errors: { _form: 'rate_limited' } };
  const parsed = parseTripInput(formFields(form), { create: true });
  if (!parsed.ok) return { errors: parsed.errors };
  const airports = await formAirports(form, parsed.data);
  if (!airports.ok) return { errors: airports.errors };
  const db = getPrisma();
  const plan = await billingRepo.entitlements(db, user.id);
  let id: string;
  try {
    id = (
      await tripRepo.createTrip(db, user.id, parsed.data, {
        today: new Date().toISOString().slice(0, 10),
        limit: plan.maxUpcomingTrips,
        airports: airports.data,
      })
    ).id;
  } catch (error) {
    if (error instanceof TripLimitError)
      return { limit: { n: error.limit, premium: plan.premium } };
    throw error;
  }
  revalidatePath('/[locale]/trips', 'page');
  redirect(`/${locale}/trips/${id}?toast=created`);
}

export async function updateTripAction(
  _prev: TripFormState,
  form: FormData,
): Promise<TripFormState> {
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const user = await userOrRedirect(locale, `/trips/${id}`);
  if (!(await allowed(user.id))) return { errors: { _form: 'rate_limited' } };
  const db = getPrisma();
  const current = await tripRepo.getTrip(db, user.id, id);
  if (!current) redirect(`/${locale}/trips`);
  // Fields the form does not show are kept (partner links, saved prices, notes).
  const parsed = parseTripInput(
    {
      flightUrl: current.flightUrl,
      hotelUrl: current.hotelUrl,
      savedPriceCents: current.savedPriceCents,
      savedHotelCents: current.savedHotelCents,
      savedCurrency: current.savedCurrency,
      notes: current.notes,
      ...formFields(form),
    },
    { create: false },
  );
  if (!parsed.ok) return { errors: parsed.errors };
  const airports = await formAirports(form, parsed.data);
  if (!airports.ok) return { errors: airports.errors };
  const plan = await billingRepo.entitlements(db, user.id);
  try {
    await tripRepo.updateTrip(db, user.id, id, parsed.data, {
      today: new Date().toISOString().slice(0, 10),
      limit: plan.maxUpcomingTrips,
      airports: airports.data,
    });
  } catch (error) {
    if (error instanceof TripLimitError)
      return { limit: { n: error.limit, premium: plan.premium } };
    throw error;
  }
  revalidatePath('/[locale]/trips', 'page');
  redirect(`/${locale}/trips/${id}?toast=updated`);
}

export async function deleteTripAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  await tripRepo.deleteTrip(getPrisma(), user.id, String(form.get('id') ?? ''));
  revalidatePath('/[locale]/trips', 'page');
  redirect(`/${locale}/trips?toast=deleted`);
}

/** One switch on the trip page (saved immediately; the client reverts on `ok: false`). */
export async function setTripSettingAction(
  id: string,
  settings: TripSettings,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || !(await allowed(user.id))) return { ok: false };
  const parsed = tripSettingsSchema.safeParse(settings);
  if (!parsed.success) return { ok: false };
  const t = await tripRepo.updateTripSettings(getPrisma(), user.id, id, parsed.data);
  return { ok: t !== null };
}

export async function saveTripNotesAction(
  id: string,
  notes: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user || !(await allowed(user.id))) return { ok: false };
  const parsed = tripNotesSchema.safeParse(notes);
  if (!parsed.success) return { ok: false, error: 'notes_too_long' };
  return { ok: await tripRepo.setTripNotes(getPrisma(), user.id, id, parsed.data) };
}

export type SaveTripResult =
  | { status: 'saved'; id: string }
  | { status: 'limit'; n: number; premium: boolean }
  | { status: 'signed_out' }
  | { status: 'error' };

/**
 * "Save trip" on weekend cards and "Save as trip" on the calculator. The same trip
 * (destination + dates) is not saved twice: its id is returned instead.
 */
export async function saveTripFromCardAction(
  raw: Record<string, unknown>,
): Promise<SaveTripResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'signed_out' };
  if (!(await allowed(user.id))) return { status: 'error' };
  const parsed = parseTripInput(
    { ...raw, originAirport: raw.originAirport ?? user.homeAirport ?? 'GYD' },
    { create: true },
  );
  if (!parsed.ok) return { status: 'error' };
  const db = getPrisma();
  const today = new Date().toISOString().slice(0, 10);
  const existing = (await tripRepo.savedTripKeys(db, user.id, today)).get(
    tripRepo.tripKey(parsed.data.destinationCode, parsed.data.startDate, parsed.data.endDate),
  );
  if (existing) return { status: 'saved', id: existing };
  const plan = await billingRepo.entitlements(db, user.id);
  try {
    const t = await tripRepo.createTrip(db, user.id, parsed.data, {
      today,
      limit: plan.maxUpcomingTrips,
    });
    revalidatePath('/[locale]/trips', 'page');
    return { status: 'saved', id: t.id };
  } catch (error) {
    if (error instanceof TripLimitError)
      return { status: 'limit', n: error.limit, premium: plan.premium };
    console.error('[trips] save failed', error instanceof Error ? error.message : error);
    return { status: 'error' };
  }
}

export type TripBudgetResult = { ok: true } | { ok: false; reason: 'limit' | 'invalid' | 'error' };

/**
 * "Dəyiş" on the trip budget: saves the calculator inputs back to the trip (start date, days,
 * travellers, style); everything else on the trip is kept.
 */
export async function saveTripBudgetAction(
  id: string,
  v: { startDate: string; days: number; travelers: number; style: string },
): Promise<TripBudgetResult> {
  const user = await getCurrentUser();
  if (!user || !(await allowed(user.id))) return { ok: false, reason: 'error' };
  const db = getPrisma();
  const current = await tripRepo.getTrip(db, user.id, id);
  if (!current) return { ok: false, reason: 'error' };
  const days = Number.isInteger(v.days) && v.days >= 1 ? v.days : 0;
  if (!days || !/^\d{4}-\d{2}-\d{2}$/.test(v.startDate)) return { ok: false, reason: 'invalid' };
  const parsed = parseTripInput(
    {
      destinationCode: current.destinationCode,
      originAirport: current.originAirport,
      startDate: v.startDate,
      endDate: addDays(v.startDate, days - 1),
      travelers: String(v.travelers),
      style: v.style,
      flightUrl: current.flightUrl,
      hotelUrl: current.hotelUrl,
      savedPriceCents: current.savedPriceCents,
      savedHotelCents: current.savedHotelCents,
      savedCurrency: current.savedCurrency,
      notes: current.notes,
    },
    { create: true },
  );
  if (!parsed.ok) return { ok: false, reason: 'invalid' };
  const plan = await billingRepo.entitlements(db, user.id);
  try {
    await tripRepo.updateTrip(db, user.id, id, parsed.data, {
      today: new Date().toISOString().slice(0, 10),
      limit: plan.maxUpcomingTrips,
    });
  } catch (error) {
    if (error instanceof TripLimitError) return { ok: false, reason: 'limit' };
    throw error;
  }
  revalidatePath('/[locale]/trips', 'page');
  return { ok: true };
}
