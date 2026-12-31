'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { DELAY_THRESHOLDS, REQUEST_LIMITS } from '@travelapp/core';
import { flightRepo, getPrisma } from '@travelapp/db';
import { isLocale, type Locale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { addTripFlight, trackBookingFlights } from '@/lib/flight-alerts';
import { withinLimit } from '@/lib/rate-limit';

/** Canlı uçuş bildirişləri: web forms (the app uses /api/v1/trips/:id/flights). */

export type AddFlightState = {
  ok?: boolean;
  errors?: Record<string, string>;
  error?: string;
  limit?: number;
} | null;

function localeOf(form: FormData): Locale {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

const str = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' ? v : '';
};

async function userOrRedirect(locale: string, next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${next}`)}`);
  return user;
}

export async function addFlightAction(
  _prev: AddFlightState,
  form: FormData,
): Promise<AddFlightState> {
  const locale = localeOf(form);
  const tripId = str(form, 'tripId');
  const user = await userOrRedirect(locale, `/trips/${tripId}`);
  if (!(await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`)))
    return { error: 'rate_limited' };
  const r = await addTripFlight(
    user.id,
    tripId,
    {
      flightNumber: str(form, 'flightNumber'),
      date: str(form, 'date'),
      delayThreshold: str(form, 'delayThreshold'),
    },
    locale,
  );
  if (!r.ok) return { error: r.error, errors: r.errors, limit: r.limit };
  revalidatePath(`/${locale}/trips/${tripId}`);
  return { ok: true };
}

/** Remove (confirm dialog posts `id`, `locale`, `back`). */
export async function removeFlightAction(form: FormData) {
  const locale = localeOf(form);
  const back = str(form, 'back').startsWith(`/${locale}/`) ? str(form, 'back') : `/${locale}/trips`;
  const user = await userOrRedirect(locale, back.slice(locale.length + 1));
  if (await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`))
    await flightRepo.removeFlight(getPrisma(), user.id, str(form, 'id'));
  revalidatePath(back);
  redirect(`${back}#flight-status`);
}

export async function setFlightThresholdAction(form: FormData) {
  const locale = localeOf(form);
  const back = str(form, 'back').startsWith(`/${locale}/`) ? str(form, 'back') : `/${locale}/trips`;
  const user = await userOrRedirect(locale, back.slice(locale.length + 1));
  const n = Number(str(form, 'delayThreshold'));
  if (
    (DELAY_THRESHOLDS as readonly number[]).includes(n) &&
    (await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`))
  )
    await flightRepo.setDelayThreshold(getPrisma(), user.id, str(form, 'id'), n);
  revalidatePath(back);
  redirect(`${back}#flight-status`);
}

/** Booking page "Canlı statusu izlə". */
export async function trackBookingAction(form: FormData) {
  const locale = localeOf(form);
  const bookingId = str(form, 'bookingId');
  const user = await userOrRedirect(locale, `/bookings/${bookingId}`);
  let toast = 'flightsTracked';
  if (!(await withinLimit(REQUEST_LIMITS.flightTrack, `user:${user.id}`))) toast = 'rateLimited';
  else {
    const r = await trackBookingFlights(user.id, bookingId);
    if (!r.ok) toast = r.error === 'flight_limit' ? 'flightLimit' : 'error';
  }
  revalidatePath(`/${locale}/bookings/${bookingId}`);
  redirect(`/${locale}/bookings/${bookingId}?toast=${toast}#flight-status`);
}
