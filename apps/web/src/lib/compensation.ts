import 'server-only';
import { z } from 'zod';
import {
  assessClaim,
  createFlightStatusProvider,
  parseFlightNumber,
  type Assessment,
  type ClaimFacts,
  type FlightStatus,
} from '@travelapp/core/compensation';

export const DISRUPTIONS = ['delay', 'cancellation', 'denied_boarding'] as const;
export const REASONS = [
  'technical',
  'airline_staff_strike',
  'weather',
  'air_traffic_control',
  'security',
  'other_extraordinary',
  'unknown',
] as const;

export type CheckField = 'flight' | 'date' | 'from' | 'to' | 'delay' | 'notice';
export type CheckErrorCode =
  'flight' | 'date' | 'airport' | 'sameAirport' | 'delay' | 'notice' | 'generic';

export interface CheckValues {
  flight: string;
  date: string;
  from: string;
  to: string;
  type: string;
  delay: string;
  notice: string;
  earlier: string;
  later: string;
  reason: string;
  volunteered: string;
}

const optInt = (max: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? undefined : Number(v)),
    z.number().int().min(0).max(max).optional(),
  );

export function readCheckValues(sp: Record<string, string | string[] | undefined>): CheckValues {
  const s = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string).trim().slice(0, 40) : '');
  return {
    flight: s('flight').toUpperCase(),
    date: s('date'),
    from: s('from').toUpperCase(),
    to: s('to').toUpperCase(),
    type: s('type') || 'delay',
    delay: s('delay'),
    notice: s('notice'),
    earlier: s('earlier'),
    later: s('later'),
    reason: s('reason') || 'unknown',
    volunteered: s('volunteered'),
  };
}

export interface CheckResult {
  assessment: Assessment;
  status: FlightStatus | null;
  usedStatusDelay: boolean;
  isMockStatus: boolean;
  carrier: string;
}

/** Validates the form and runs the rule engine. Never sends anything anywhere. */
export async function runCheck(
  v: CheckValues,
  today: string,
): Promise<
  | { ok: true; result: CheckResult }
  | { ok: false; errors: Partial<Record<CheckField, CheckErrorCode>> }
> {
  const errors: Partial<Record<CheckField, CheckErrorCode>> = {};
  const fn = parseFlightNumber(v.flight);
  if (!fn) errors.flight = 'flight';
  const minDate = `${Number(today.slice(0, 4)) - 6}${today.slice(4)}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || v.date > today || v.date < minDate)
    errors.date = 'date';
  if (!/^[A-Z]{3}$/.test(v.from)) errors.from = 'airport';
  if (!/^[A-Z]{3}$/.test(v.to)) errors.to = 'airport';
  else if (v.to === v.from) errors.to = 'sameAirport';
  const delay = optInt(2880).safeParse(v.delay);
  if (!delay.success) errors.delay = 'delay';
  const notice = optInt(365).safeParse(v.notice);
  if (!notice.success) errors.notice = 'notice';
  const earlier = optInt(2880).safeParse(v.earlier);
  const later = optInt(2880).safeParse(v.later);
  if (Object.keys(errors).length > 0 || !fn) return { ok: false, errors };

  const disruption = (DISRUPTIONS as readonly string[]).includes(v.type)
    ? (v.type as ClaimFacts['disruption'])
    : 'delay';
  const reason = (REASONS as readonly string[]).includes(v.reason)
    ? (v.reason as ClaimFacts['reason'])
    : 'unknown';

  const provider = createFlightStatusProvider();
  let status: FlightStatus | null = null;
  try {
    status = await provider.getStatus(`${fn.carrier}${fn.number}`, v.date);
  } catch (error) {
    console.error('[flight-status]', error instanceof Error ? error.message : error);
  }
  const typedDelay = delay.success ? delay.data : undefined;
  const statusDelay = status?.arrivalDelayMinutes ?? undefined;
  const usedStatusDelay =
    disruption === 'delay' && typedDelay === undefined && statusDelay !== undefined;

  const reroute =
    earlier.success && later.success && (earlier.data !== undefined || later.data !== undefined)
      ? { departedEarlierMinutes: earlier.data ?? 0, arrivedLaterMinutes: later.data ?? 0 }
      : null;

  const assessment = assessClaim({
    from: v.from,
    to: v.to,
    carrier: fn.carrier,
    disruption,
    arrivalDelayMinutes: typedDelay ?? statusDelay ?? 0,
    noticeDays: notice.success ? notice.data : undefined,
    reroute,
    reason,
    volunteered: v.volunteered === '1',
  });
  return {
    ok: true,
    result: {
      assessment,
      status,
      usedStatusDelay,
      isMockStatus: provider.name === 'mock',
      carrier: fn.carrier,
    },
  };
}
