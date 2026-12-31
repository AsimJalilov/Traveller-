import { format, formatDate } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/** "5 yanvar" for a calendar day (never shifted by time zones). */
export function flightDay(locale: Locale, day: string): string {
  return formatDate(locale, new Date(`${day}T12:00:00Z`), {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** "10:45" as printed in a local-with-offset time ("2027-01-05T10:45+04:00"). */
export const flightClock = (iso: string | null | undefined) =>
  (iso ? /T(\d{2}:\d{2})/.exec(iso)?.[1] : undefined) ?? '';

export type FlightMessageEvent =
  | { kind: 'delay'; minutes: number; newTime: string | null; gate: string | null }
  | { kind: 'delay_reduced'; minutes: number; newTime: string | null }
  | { kind: 'cancelled' }
  | { kind: 'diverted'; airport: string | null }
  | { kind: 'gate'; from: string; to: string }
  | { kind: 'terminal'; from: string; to: string };

export interface FlightMessageInput {
  event: FlightMessageEvent;
  /** Display number, e.g. "J2 8023". */
  flight: string;
  from: string | null;
  to: string | null;
  /** Local departure date YYYY-MM-DD. */
  date: string;
  /** Absolute link to the trip / booking page. */
  url: string;
  /** Absolute compensation-check link, when the rule engine may say yes. */
  compensationUrl: string | null;
  mock: boolean;
}

/**
 * Flight notice (delay, cancellation, gate, terminal, diversion). Only the flight number, route,
 * date and the changed value go into the message: no names or booking data.
 */
export function buildFlightMessage(locale: Locale, i: FlightMessageInput) {
  const t = getMessages(locale).flightAlerts.msg;
  const route = i.from && i.to ? `${i.from} → ${i.to}` : i.flight;
  const vars = { flight: i.flight, route, date: flightDay(locale, i.date) };
  const e = i.event;
  let subject: string;
  const lines: string[] = [];
  switch (e.kind) {
    case 'delay':
      subject = format(t.delaySubject, { ...vars, minutes: e.minutes });
      lines.push(format(t.delayText, { ...vars, time: flightClock(e.newTime) }));
      if (e.gate) lines.push(format(t.gateLine, { gate: e.gate }));
      break;
    case 'delay_reduced':
      subject = format(t.reducedSubject, vars);
      lines.push(format(t.reducedText, { ...vars, time: flightClock(e.newTime) }));
      break;
    case 'cancelled':
      subject = format(t.cancelledSubject, vars);
      lines.push(format(t.cancelledText, vars));
      break;
    case 'diverted':
      subject = format(t.divertedSubject, vars);
      lines.push(
        e.airport
          ? format(t.divertedText, { ...vars, airport: e.airport })
          : format(t.divertedUnknown, vars),
      );
      break;
    case 'gate':
      subject = format(t.gateSubject, { ...vars, from: e.from, to: e.to });
      lines.push(format(t.gateText, { ...vars, to: e.to }));
      break;
    case 'terminal':
      subject = format(t.terminalSubject, { ...vars, from: e.from, to: e.to });
      lines.push(format(t.terminalText, { ...vars, to: e.to }));
      break;
  }
  if (i.compensationUrl) lines.push(format(t.compensation, { url: i.compensationUrl }));
  if (i.mock) lines.push(t.mock);
  return { subject, text: lines.join('\n'), url: i.url, linkLabel: t.cta };
}

export interface BookingChangeMessageInput {
  kind: 'schedule_change' | 'cancellation' | 'resolved';
  route: string;
  bookingRef: string;
  /** First new segment, for the schedule-change summary. */
  newFlight: { flight: string; day: string; time: string } | null;
  action?: 'accepted' | 'cancelled' | 'changed' | null;
  url: string;
}

/** Airline-initiated change on a booking. The booking reference is the user's own data. */
export function buildBookingChangeMessage(locale: Locale, i: BookingChangeMessageInput) {
  const m = getMessages(locale).flightAlerts;
  const t = m.msg;
  const vars = { route: i.route, ref: i.bookingRef };
  if (i.kind === 'resolved') {
    const action = m.booking.resolved[i.action ?? 'changed'];
    return {
      subject: format(t.resolvedSubject, vars),
      text: format(t.resolvedText, { ...vars, action }),
      url: i.url,
      linkLabel: t.bookingCta,
    };
  }
  if (i.kind === 'cancellation' || !i.newFlight)
    return {
      subject: format(i.kind === 'cancellation' ? t.cancelSubject : t.changeSubject, vars),
      text: format(t.cancelText, vars),
      url: i.url,
      linkLabel: t.bookingCta,
    };
  return {
    subject: format(t.changeSubject, vars),
    text: format(t.changeText, {
      ...vars,
      summary: format(t.changeSummary, {
        flight: i.newFlight.flight,
        date: flightDay(locale, i.newFlight.day),
        time: i.newFlight.time,
      }),
    }),
    url: i.url,
    linkLabel: t.bookingCta,
  };
}
