'use server';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS, parseForm, type FieldErrors } from '@travelapp/core';
import {
  OfferUnavailableError,
  contactSchema,
  createBookingProvider,
  isAdultOn,
  passengerSchema,
  type PassengerInput,
} from '@travelapp/core/booking';
import { bookingRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';
import { offerTransitAckMissing } from '@/lib/transit';

export type BookingFormState = {
  errors?: FieldErrors;
  /** New total after a price change, in minor units. */
  newPrice?: { cents: number; currency: string };
} | null;

export async function bookAction(
  _prev: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const l = String(form.get('locale') ?? '');
  const locale = isLocale(l) ? l : 'az';
  const offerId = String(form.get('offerId') ?? '');
  const user = await getCurrentUser();
  if (!user)
    redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/book/${offerId}`)}`);
  const provider = createBookingProvider();
  if (!provider) return { errors: { _form: 'unavailable' } };

  const offer = await provider.getOffer(offerId);
  if (!offer) return { errors: { _form: 'expired' } };
  const departDate = offer.slices[0]?.segments[0]?.departAt.slice(0, 10) ?? '';

  const errors: FieldErrors = {};
  const passengers: PassengerInput[] = [];
  offer.passengerIds.forEach((_, n) => {
    const raw = Object.fromEntries(
      ['title', 'givenName', 'familyName', 'bornOn', 'gender'].map((k) => [
        k,
        String(form.get(`p${n}.${k}`) ?? ''),
      ]),
    );
    const r = parseForm(passengerSchema, raw);
    if (!r.ok) for (const [k, v] of Object.entries(r.errors)) errors[`p${n}.${k}`] = v;
    else if (!isAdultOn(r.data.bornOn, departDate)) errors[`p${n}.bornOn`] = 'minor';
    else passengers.push(r.data);
  });
  const contact = parseForm(contactSchema, {
    email: String(form.get('email') ?? ''),
    phone: String(form.get('phone') ?? '').replace(/[\s()-]/g, ''),
  });
  if (!contact.ok) Object.assign(errors, contact.errors);
  if (form.get('consent') !== 'on') errors.consent = 'consent';
  // Tranzit: when a connection needs a visa / ETA (after exemptions), the "I have or will get
  // it" tick is required; re-checked here so a crafted post cannot skip it.
  if (
    await offerTransitAckMissing(
      offer,
      user.passports[0]?.countryCode ?? 'AZ',
      form.get('transitAck') === 'on',
    )
  )
    errors.transitAck = 'transit_ack_required';
  if (Object.keys(errors).length > 0 || !contact.ok)
    return { errors: { ...errors, _form: 'form' } };

  // The price the user reviewed; a different current price must be shown and confirmed again.
  const seen = Number(form.get('seenCents'));
  if (seen !== offer.totalCents)
    return {
      errors: { _form: 'priceChanged' },
      newPrice: { cents: offer.totalCents, currency: offer.currency },
    };
  if (!(await withinLimit(REQUEST_LIMITS.bookingCreate, user.id)))
    return { errors: { _form: 'limit' } };

  let bookingId: string;
  try {
    const order = await provider.createOrder({ offer, passengers, contact: contact.data });
    bookingId = (
      await bookingRepo.saveBooking(getPrisma(), user.id, {
        provider: provider.name,
        testMode: provider.testMode,
        offer,
        order,
        passengers,
        contact: contact.data,
      })
    ).id;
  } catch (e) {
    if (e instanceof OfferUnavailableError)
      return e.reason === 'priceChanged' && e.offer
        ? {
            errors: { _form: 'priceChanged' },
            newPrice: { cents: e.offer.totalCents, currency: e.offer.currency },
          }
        : { errors: { _form: 'expired' } };
    console.error('[booking] order failed', (e as Error).message);
    return { errors: { _form: 'failed' } };
  }
  redirect(`/${locale}/bookings/${bookingId}?toast=booked`);
}
