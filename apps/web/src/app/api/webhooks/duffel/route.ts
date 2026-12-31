import {
  AIRLINE_CHANGE_EVENT,
  createBookingChangeProvider,
  parseDuffelWebhook,
  verifyDuffelSignature,
  type AirlineChange,
} from '@travelapp/core/booking';
import type { OfferSlice } from '@travelapp/core/booking';
import { REQUEST_LIMITS } from '@travelapp/core';
import { flightRepo, getPrisma } from '@travelapp/db';
import { clientIp, withinLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Duffel webhook (`order.airline_initiated_change_detected`). The signature is checked with
 * DUFFEL_WEBHOOK_SECRET; the order's changes are then re-read from Duffel by order id (the
 * payload is used only when that read fails). Unknown orders and other events → 204. The change
 * is stored once and announced by the worker; nothing is accepted on the user's behalf.
 */
export async function POST(req: Request) {
  const secret = process.env.DUFFEL_WEBHOOK_SECRET;
  if (!secret) return new Response('Webhook not configured', { status: 503 });
  if (!(await withinLimit(REQUEST_LIMITS.duffelWebhook, await clientIp())))
    return new Response('Too many requests', { status: 429 });
  const raw = await req.text();
  if (raw.length > 500_000) return new Response('Too large', { status: 413 });
  if (!verifyDuffelSignature(raw, req.headers.get('x-duffel-signature'), secret))
    return new Response('Bad signature', { status: 401 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response('Bad body', { status: 400 });
  }
  const ev = parseDuffelWebhook(json);
  if (ev.type !== AIRLINE_CHANGE_EVENT || !ev.orderId) return new Response(null, { status: 204 });

  const provider = (() => {
    try {
      return createBookingChangeProvider(process.env);
    } catch {
      return null;
    }
  })();
  const db = getPrisma();
  const booking = provider ? await flightRepo.bookingByOrder(db, provider.name, ev.orderId) : null;
  if (!provider || !booking) return new Response(null, { status: 204 });

  let changes: AirlineChange[];
  try {
    changes = await provider.listChanges(booking.orderId, {
      itinerary: booking.itinerary as unknown as OfferSlice[],
    });
  } catch (e) {
    console.warn('[duffel-webhook] re-read failed, using the payload:', (e as Error).message);
    changes = ev.change ? [ev.change] : [];
  }
  let created = 0;
  for (const c of changes) {
    if (c.orderId !== booking.orderId) continue;
    if ((await flightRepo.upsertBookingChange(db, booking.id, c, 'webhook')).created) created++;
  }
  return Response.json({ ok: true, created });
}
