import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import { stableUnit } from '../travel/providers';
import { parseFlightNumber } from './carriers';

export type FlightState = 'scheduled' | 'landed' | 'cancelled' | 'diverted' | 'unknown';

export interface FlightStatus {
  provider: string;
  flightNumber: string; // normalized, e.g. "TK342"
  date: string; // YYYY-MM-DD, scheduled departure (local)
  from: string | null;
  to: string | null;
  state: FlightState;
  /** Delay at arrival in minutes; null when unknown or cancelled. */
  arrivalDelayMinutes: number | null;
}

export interface FlightStatusProvider {
  readonly name: string;
  getStatus(flightNumber: string, date: string): Promise<FlightStatus | null>;
}

/** Deterministic fake statuses so the claim flow works without an API key. */
export class MockFlightStatusProvider implements FlightStatusProvider {
  readonly name = 'mock';

  async getStatus(flightNumber: string, date: string): Promise<FlightStatus | null> {
    const fn = parseFlightNumber(flightNumber);
    if (!fn || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const id = `${fn.carrier}${fn.number}`;
    const u = stableUnit(`status-${id}-${date}`);
    const state: FlightState = u < 0.12 ? 'cancelled' : 'landed';
    const delay =
      state === 'cancelled' ? null : u < 0.5 ? Math.round(u * 120) : Math.round(60 + u * 300);
    return {
      provider: this.name,
      flightNumber: id,
      date,
      from: null,
      to: null,
      state,
      arrivalDelayMinutes: delay,
    };
  }
}

/** Real flight data (e.g. AeroDataBox / FlightAware): waiting for the provider choice and key. */
export class ApiFlightStatusProvider implements FlightStatusProvider {
  readonly name = 'api';
  constructor(key: string | undefined) {
    if (!key)
      throw new ProviderNotConfiguredError('ApiFlightStatusProvider', 'FLIGHT_STATUS_API_KEY');
  }
  async getStatus(): Promise<FlightStatus | null> {
    throw new ProviderNotImplementedError('ApiFlightStatusProvider', 'getStatus');
  }
}

export function createFlightStatusProvider(
  env: Record<string, string | undefined> = process.env,
): FlightStatusProvider {
  const name = env.FLIGHT_STATUS_PROVIDER || 'mock';
  if (name === 'mock') return new MockFlightStatusProvider();
  if (name === 'api') return new ApiFlightStatusProvider(env.FLIGHT_STATUS_API_KEY);
  throw new Error(`Unknown FLIGHT_STATUS_PROVIDER "${name}" (expected mock | api)`);
}
