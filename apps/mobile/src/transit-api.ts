import type { Api } from './api-core';

/**
 * Tranzit viza yoxlaması client (`/api/v1/transit-check`, `/trips/:id/transit`). Every text is
 * worded by the server in the request language; the app holds no rules.
 */
export type TransitVerdict = 'visa_required' | 'eta_required' | 'conditional' | 'unknown' | 'ok';

export interface TransitRow {
  airport: string;
  title: string;
  slice: number;
  sliceLabel: string | null;
  verdict: TransitVerdict;
  verdictText: string;
  scenarioText: string;
  layoverText: string | null;
  reasons: string[];
  conditions: string | null;
  exemption: string | null;
  maxHours: string | null;
  eta: { label: string; url: string } | null;
  sourceUrl: string | null;
  alternate: string | null;
  skipped: string | null;
  askHeld: boolean;
}

export interface TransitResultView {
  verdict: TransitVerdict | null;
  verdictText: string | null;
  connectionsText: string;
  connections: number;
  airports: string[];
  rows: TransitRow[];
  askHeld: boolean;
  needsAck: boolean;
  disclaimer: string;
}

export interface HeldVisas {
  visas: string[];
  residence: string[];
  none: boolean;
}

export interface TripTransit extends TransitResultView {
  passport: string;
  held: HeldVisas | null;
  hasConnections: boolean;
}

export type LayoverBucket = 'lt6' | '6to12' | '12to24' | 'gt24' | 'night' | 'unknown';

export interface CheckerBody {
  passport: string;
  from: string;
  to: string;
  via: { airport: string; layover: LayoverBucket; leaves: boolean }[];
  heldVisas: string[] | null;
  heldResidence: string[] | null;
  travelDate: string;
}

export const VISA_CODES = [
  'SCHENGEN',
  'US',
  'GB',
  'CA',
  'IE',
  'AU',
  'JP',
  'NZ',
  'KR',
  'SG',
] as const;
export const RESIDENCE_CODES = ['EEA', ...VISA_CODES] as const;
export const LAYOVER_BUCKETS: readonly LayoverBucket[] = [
  'lt6',
  '6to12',
  '12to24',
  'gt24',
  'night',
  'unknown',
];

const changed = new Set<string>();
export const markTransitChanged = (tripId: string) => void changed.add(tripId);
export const takeTransitChanged = (tripId: string) => changed.delete(tripId);

export function createTransitApi(api: Api) {
  const call = api.raw;
  const q = (locale: string) => new URLSearchParams({ locale }).toString();
  return {
    check: (body: CheckerBody, locale: string) =>
      call<TransitResultView & { passport: string }>(`/transit-check?${q(locale)}`, {
        method: 'POST',
        auth: true,
        optionalAuth: true,
        body: JSON.stringify(body),
      }),
    trip: (tripId: string, locale: string) =>
      call<TripTransit>(`/trips/${encodeURIComponent(tripId)}/transit?${q(locale)}`, {
        auth: true,
      }),
    saveHeld: (tripId: string, held: HeldVisas | null) =>
      call<{ transitHeldVisas: HeldVisas | null }>(`/trips/${encodeURIComponent(tripId)}`, {
        method: 'PATCH',
        auth: true,
        body: JSON.stringify({ transitHeldVisas: held }),
      }),
  };
}
