import type { Api } from './api-core';

/**
 * Gün-gün plan client (`/api/v1/trips/:id/plan…`). Texts (day titles, dates, categories, "edited
 * by") come ready-made from the server, like the flights screen (Hermes lacks az date formats).
 */
export type PlanCategory = 'sight' | 'food' | 'transport' | 'stay' | 'other';

export interface PlanItem {
  id: string;
  day: number | null;
  startTime: string | null;
  endTime: string | null;
  timeText: string | null;
  category: PlanCategory;
  categoryText: string;
  title: string;
  place: string | null;
  note: string | null;
  mapsUrl: string;
  editedBy: string | null;
  canUp: boolean;
  canDown: boolean;
}

export interface PlanDay {
  day: number;
  date: string;
  title: string;
  dateText: string;
  items: PlanItem[];
  routeUrl: string | null;
  routeNote: string | null;
  full: boolean;
  fullText: string | null;
}

export interface TripPlan {
  tripId: string;
  access: 'owner' | 'member';
  canEdit: boolean;
  trip: { destinationCode: string; name: string; flag: string; range: string };
  days: PlanDay[];
  unplanned: PlanItem[];
  count: number;
  tripFull: boolean;
  limits: { perDay: number; perTrip: number };
  categories: { value: PlanCategory; label: string }[];
  dayOptions: { value: string; label: string }[];
  /** Tranzit lines per day number (owner only; first / last day). */
  travelNotes?: Record<string, string[]>;
}

export interface PlanItemBody {
  title: string;
  startTime: string | null;
  endTime: string | null;
  category: PlanCategory;
  place: string | null;
  note: string | null;
  /** 1…N, or null for Plansız. */
  day: number | null;
}

/** Same limits as the server (packages/core/src/trips/day-plan.ts). */
export const PLAN_TITLE_MAX = 80;
export const PLAN_PLACE_MAX = 160;
export const PLAN_NOTE_MAX = 500;

const changedTrips = new Set<string>();
/** The plan screen marks its trip so the trip screen reloads the row (and the offline pack). */
export const markPlanChanged = (tripId: string) => void changedTrips.add(tripId);
export const takePlanChanged = (tripId: string) => changedTrips.delete(tripId);

export function createPlanApi(api: Api) {
  const call = api.raw;
  const q = (locale: string) => new URLSearchParams({ locale }).toString();
  const trip = (tripId: string) => `/trips/${encodeURIComponent(tripId)}/plan`;
  const item = (tripId: string, itemId: string) =>
    `${trip(tripId)}/items/${encodeURIComponent(itemId)}`;
  return {
    get: (tripId: string, locale: string) =>
      call<TripPlan>(`${trip(tripId)}?${q(locale)}`, { auth: true }),
    add: (tripId: string, body: PlanItemBody, locale: string) =>
      call<{ item: PlanItem }>(`${trip(tripId)}/items?${q(locale)}`, {
        method: 'POST',
        auth: true,
        body: JSON.stringify(body),
      }),
    update: (tripId: string, itemId: string, body: PlanItemBody, locale: string) =>
      call<{ item: PlanItem }>(`${item(tripId, itemId)}?${q(locale)}`, {
        method: 'PATCH',
        auth: true,
        body: JSON.stringify(body),
      }),
    move: (
      tripId: string,
      itemId: string,
      body: { direction: 'up' | 'down' } | { day: number | null },
    ) =>
      call<{ ok: true }>(`${item(tripId, itemId)}/move`, {
        method: 'POST',
        auth: true,
        body: JSON.stringify(body),
      }),
    remove: (tripId: string, itemId: string) =>
      call<null>(item(tripId, itemId), { method: 'DELETE', auth: true }),
  };
}
