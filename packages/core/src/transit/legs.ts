import type { TransitLeg } from './types';

/** Segment shape of booking offers / stored bookings (structural, so this stays client-safe). */
export interface TransitSegmentLike {
  from: string;
  to: string;
  departAt?: string;
  arriveAt?: string;
  fromTerminal?: string | null;
  toTerminal?: string | null;
  stops?: string[] | null;
}

/** Legs of one offer / booking: every segment on the same ticket. */
export function legsFromSlices(
  slices: readonly { segments: readonly TransitSegmentLike[] }[],
  ticket: string,
): TransitLeg[][] {
  return slices.map((s) =>
    s.segments.map((g) => ({
      from: g.from,
      to: g.to,
      ...(g.departAt ? { departAt: g.departAt } : {}),
      ...(g.arriveAt ? { arriveAt: g.arriveAt } : {}),
      ...(g.fromTerminal ? { fromTerminal: g.fromTerminal } : {}),
      ...(g.toTerminal ? { toTerminal: g.toTerminal } : {}),
      ...(g.stops?.length ? { stops: [...g.stops] } : {}),
      ticket,
    })),
  );
}

/**
 * Legs from airports only (trip picks: origin → transits → arrival): no times, ticketing
 * unknown, so the engine shows the airside verdict with the landside alternate.
 */
export function legsFromAirports(airports: readonly string[]): TransitLeg[][] {
  const legs: TransitLeg[] = [];
  for (let i = 0; i + 1 < airports.length; i++) {
    const from = airports[i];
    const to = airports[i + 1];
    if (from && to && from !== to) legs.push({ from, to });
  }
  return legs.length ? [legs] : [];
}

/** Connection airports of a quote (search cards): one slice, same ticket, no times. */
export function legsFromConnections(
  origin: string,
  connections: readonly string[],
  destination: string,
): TransitLeg[][] {
  const stops = [origin, ...connections, destination];
  const legs: TransitLeg[] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const from = stops[i];
    const to = stops[i + 1];
    if (from && to) legs.push({ from, to, ticket: 'quote' });
  }
  return [legs];
}
