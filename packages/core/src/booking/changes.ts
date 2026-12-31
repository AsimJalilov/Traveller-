import { createHmac, timingSafeEqual } from 'node:crypto';
import { ProviderNotConfiguredError } from '../providers/errors';
import { isoDurationMinutes } from './providers';
import type { OfferSlice } from './types';

/**
 * Airline-initiated changes on orders booked through Duffel (schedule changes, cancellations).
 * We only read and show them: nothing here accepts, cancels or changes an order.
 */

export type AirlineChangeKind = 'schedule_change' | 'cancellation';
export type AirlineChangeAction = 'accepted' | 'cancelled' | 'changed';

export interface AirlineChange {
  id: string;
  orderId: string;
  kind: AirlineChangeKind;
  removed: OfferSlice[];
  added: OfferSlice[];
  actionTaken: AirlineChangeAction | null;
  actionTakenAt: string | null;
  createdAt: string;
}

export interface BookingChangeProvider {
  readonly name: string;
  /** Every airline-initiated change on the order (Duffel: filtered by order_id). */
  listChanges(orderId: string, context?: { itinerary: OfferSlice[] }): Promise<AirlineChange[]>;
}

// ---------- Duffel ----------

interface DuffelChangeSegment {
  origin?: { iata_code?: string };
  destination?: { iata_code?: string };
  departing_at?: string;
  arriving_at?: string;
  marketing_carrier?: { iata_code?: string };
  marketing_carrier_flight_number?: string;
}
interface DuffelChangeSlice {
  duration?: string | null;
  segments?: DuffelChangeSegment[];
}
export interface DuffelAirlineChange {
  id?: string;
  order_id?: string;
  added?: DuffelChangeSlice[];
  removed?: DuffelChangeSlice[];
  action_taken?: string | null;
  action_taken_at?: string | null;
  created_at?: string;
}

const mapSlice = (s: DuffelChangeSlice): OfferSlice => ({
  durationMinutes: isoDurationMinutes(s.duration ?? null),
  segments: (s.segments ?? []).map((g) => ({
    from: g.origin?.iata_code ?? '',
    to: g.destination?.iata_code ?? '',
    departAt: g.departing_at ?? '',
    arriveAt: g.arriving_at ?? '',
    carrier: g.marketing_carrier?.iata_code ?? '',
    flightNumber: `${g.marketing_carrier?.iata_code ?? ''}${g.marketing_carrier_flight_number ?? ''}`,
  })),
});

const ACTIONS = new Set<AirlineChangeAction>(['accepted', 'cancelled', 'changed']);

/** One Duffel airline-initiated change; null when it has no id or order id. */
export function mapDuffelChange(c: DuffelAirlineChange): AirlineChange | null {
  if (!c.id || !c.order_id) return null;
  const added = (c.added ?? []).map(mapSlice);
  const removed = (c.removed ?? []).map(mapSlice);
  const action =
    c.action_taken && ACTIONS.has(c.action_taken as AirlineChangeAction)
      ? (c.action_taken as AirlineChangeAction)
      : null;
  return {
    id: c.id,
    orderId: c.order_id,
    kind: added.length === 0 && removed.length > 0 ? 'cancellation' : 'schedule_change',
    added,
    removed,
    actionTaken: action,
    actionTakenAt: c.action_taken_at ?? null,
    createdAt: c.created_at ?? new Date().toISOString(),
  };
}

type Fetch = typeof fetch;

/** `GET /air/airline_initiated_changes?order_id=…` (Duffel v2). Read only. */
export class DuffelBookingChangeProvider implements BookingChangeProvider {
  readonly name = 'duffel';
  constructor(
    private readonly token: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async listChanges(orderId: string): Promise<AirlineChange[]> {
    const res = await this.fetchImpl(
      `https://api.duffel.com/air/airline_initiated_changes?order_id=${encodeURIComponent(orderId)}`,
      {
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Duffel-Version': 'v2',
          Accept: 'application/json',
        },
      },
    );
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`Duffel airline_initiated_changes failed (${res.status})`);
    const json = (await res.json().catch(() => ({}))) as { data?: DuffelAirlineChange[] };
    return (json.data ?? []).map(mapDuffelChange).filter((c): c is AirlineChange => c !== null);
  }
}

// ---------- Mock ----------

const shift = (iso: string, minutes: number) => {
  // Duffel times are local without an offset ("2027-01-05T10:00:00"); keep that form.
  const ms = Date.parse(iso.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}Z`);
  if (!Number.isFinite(ms)) return iso;
  const out = new Date(ms + minutes * 60_000).toISOString();
  return iso.endsWith('Z') ? out : out.slice(0, 19);
};

/**
 * Test changes for mock orders (`mock_ord_…`): none unless MOCK_BOOKING_CHANGE is
 * `schedule_change` (first slice moved 4 h later, flight number +2) or `cancellation`.
 */
export class MockBookingChangeProvider implements BookingChangeProvider {
  readonly name = 'mock';
  constructor(
    private readonly scenario: AirlineChangeKind | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listChanges(orderId: string, context?: { itinerary: OfferSlice[] }) {
    if (!this.scenario || !orderId.startsWith('mock_ord_')) return [];
    const first = context?.itinerary[0];
    if (!first) return [];
    const added =
      this.scenario === 'cancellation'
        ? []
        : [
            {
              durationMinutes: first.durationMinutes,
              segments: first.segments.map((g) => ({
                ...g,
                departAt: shift(g.departAt, 240),
                arriveAt: shift(g.arriveAt, 240),
                flightNumber: g.flightNumber.replace(/(\d+)$/, (n) => String(Number(n) + 2)),
              })),
            },
          ];
    return [
      {
        id: `mock_aic_${orderId.slice(9)}_${this.scenario}`,
        orderId,
        kind: this.scenario,
        removed: [first],
        added,
        actionTaken: null,
        actionTakenAt: null,
        createdAt: this.now().toISOString(),
      },
    ];
  }
}

/** Follows BOOKING_PROVIDER: duffel (DUFFEL_ACCESS_TOKEN) | mock (MOCK_BOOKING_CHANGE) | off. */
export function createBookingChangeProvider(
  env: Record<string, string | undefined> = process.env,
): BookingChangeProvider | null {
  switch (env.BOOKING_PROVIDER ?? 'mock') {
    case 'off':
      return null;
    case 'duffel':
      if (!env.DUFFEL_ACCESS_TOKEN)
        throw new ProviderNotConfiguredError('Duffel', 'DUFFEL_ACCESS_TOKEN');
      return new DuffelBookingChangeProvider(env.DUFFEL_ACCESS_TOKEN);
    default: {
      const s = env.MOCK_BOOKING_CHANGE;
      return new MockBookingChangeProvider(
        s === 'schedule_change' || s === 'cancellation' ? s : null,
      );
    }
  }
}

// ---------- Webhooks ----------

export const DUFFEL_SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Duffel webhook signature: header `X-Duffel-Signature: t=<unix seconds>,v1=<hex>`, where v1 is
 * HMAC-SHA256(secret, `<t>.<raw body>`). Constant-time compare, ±5 min tolerance.
 */
export function verifyDuffelSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  now: Date = new Date(),
): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const ts = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v ?? '');
  if (!ts || !/^\d+$/.test(ts) || sigs.length === 0) return false;
  if (Math.abs(now.getTime() / 1000 - Number(ts)) > DUFFEL_SIGNATURE_TOLERANCE_SECONDS)
    return false;
  const expected = createHmac('sha256', secret).update(`${ts}.${rawBody}`, 'utf8').digest();
  return sigs.some((s) => {
    if (!/^[0-9a-f]+$/i.test(s)) return false;
    const got = Buffer.from(s, 'hex');
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/** For tests and the smoke run: the header Duffel would send for this body. */
export function signDuffelWebhook(rawBody: string, secret: string, now: Date = new Date()) {
  const ts = Math.floor(now.getTime() / 1000);
  const v1 = createHmac('sha256', secret).update(`${ts}.${rawBody}`, 'utf8').digest('hex');
  return `t=${ts},v1=${v1}`;
}

export const AIRLINE_CHANGE_EVENT = 'order.airline_initiated_change_detected';

/**
 * Reads a webhook event: `{ data: { id, type, object } }` or `{ id, type, data: { object } }`.
 * The order id comes from the change's `order_id` (or an order object's `id`).
 */
export function parseDuffelWebhook(json: unknown): {
  eventId: string | null;
  type: string | null;
  orderId: string | null;
  change: AirlineChange | null;
} {
  const root = (json ?? {}) as Record<string, unknown>;
  const ev = (
    root.type ? root : ((root.data as Record<string, unknown> | undefined) ?? {})
  ) as Record<string, unknown>;
  const data = ev.data as Record<string, unknown> | undefined;
  const obj = (ev.object ?? data?.object ?? {}) as Record<string, unknown>;
  const orderId =
    typeof obj.order_id === 'string'
      ? obj.order_id
      : typeof obj.id === 'string' && obj.id.startsWith('ord_')
        ? obj.id
        : null;
  const change =
    typeof obj.id === 'string' && !obj.id.startsWith('ord_')
      ? mapDuffelChange(obj as DuffelAirlineChange)
      : null;
  return {
    eventId: typeof ev.id === 'string' ? ev.id : null,
    type: typeof ev.type === 'string' ? ev.type : null,
    orderId,
    change,
  };
}
