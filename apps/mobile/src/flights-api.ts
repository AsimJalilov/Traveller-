import type { Api } from './api-core';

/**
 * Canlı uçuş bildirişləri client (`/api/v1/trips/:id/flights`, `/api/v1/flights/:id`). Texts come
 * ready-made from the server (Hermes lacks some az date formats).
 */
export type FlightDisplayState =
  | 'pending'
  | 'scheduled'
  | 'delayed'
  | 'departed'
  | 'landed'
  | 'cancelled'
  | 'diverted'
  | 'unknown';

export interface FlightCard {
  id: string;
  number: string;
  code: string;
  date: string;
  dateText: string;
  state: FlightDisplayState;
  stateText: string;
  attention: boolean;
  from: string | null;
  to: string | null;
  depTime: string | null;
  arrTime: string | null;
  depNewTime: string | null;
  arrNewTime: string | null;
  dayShift: string | null;
  terminal: string | null;
  gate: string | null;
  lines: string[];
  note: string | null;
  /** Site path (`/az/compensation?…`); open with apiBaseUrl() in front. */
  compensationHref: string | null;
  updatedText: string;
  mock: boolean;
  delayThreshold: number;
  fromBooking: boolean;
}

export interface FlightSegment {
  flight: string;
  from: string;
  to: string;
  day: string;
  depTime: string;
  arrTime: string;
}

export interface BookingChange {
  id: string;
  bookingId: string;
  kind: 'schedule_change' | 'cancellation';
  title: string;
  statusText: string;
  resolved: boolean;
  detectedText: string;
  removed: FlightSegment[];
  added: FlightSegment[];
  supportHref: string | null;
  bookingHref: string;
}

export interface TripFlights {
  enabled: boolean;
  flights: FlightCard[];
  bookingChanges: BookingChange[];
  headline: string;
  attention: boolean;
  count: number;
  limit: number;
  window: { min: string; max: string };
  thresholds: number[];
  defaultThreshold: number;
}

export type AddFlightError = {
  error: string;
  errors?: Record<string, string>;
  limit?: number;
};

const changedTrips = new Set<string>();
/** The flights screen marks its trip so the trip screen reloads the row value on focus. */
export const markFlightsChanged = (tripId: string) => void changedTrips.add(tripId);
export const takeFlightsChanged = (tripId: string) => changedTrips.delete(tripId);

export function createFlightsApi(api: Api) {
  const call = api.raw;
  const q = (locale: string) => new URLSearchParams({ locale }).toString();
  return {
    list: (tripId: string, locale: string) =>
      call<TripFlights>(`/trips/${encodeURIComponent(tripId)}/flights?${q(locale)}`, {
        auth: true,
      }),
    add: (
      tripId: string,
      body: { flightNumber: string; date: string; delayThreshold: number },
      locale: string,
    ) =>
      call<{ flight: FlightCard }>(`/trips/${encodeURIComponent(tripId)}/flights?${q(locale)}`, {
        method: 'POST',
        auth: true,
        body: JSON.stringify(body),
      }),
    setThreshold: (id: string, delayThreshold: number, locale: string) =>
      call<{ flight: FlightCard }>(`/flights/${encodeURIComponent(id)}?${q(locale)}`, {
        method: 'PATCH',
        auth: true,
        body: JSON.stringify({ delayThreshold }),
      }),
    remove: (id: string) =>
      call<null>(`/flights/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
  };
}
