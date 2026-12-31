import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import { buildBookingChangeMessage, buildFlightMessage, flightClock } from './flight-message';

const base = {
  flight: 'J2 8023',
  from: 'GYD',
  to: 'IST',
  date: '2027-01-05',
  url: 'https://x.test/az/trips/1#flights',
  compensationUrl: null,
  mock: false,
};

describe('buildFlightMessage', () => {
  it('words every event in every language without placeholders left', () => {
    const events = [
      { kind: 'delay', minutes: 45, newTime: '2027-01-05T10:45+04:00', gate: 'B12' },
      { kind: 'delay_reduced', minutes: 5, newTime: '2027-01-05T10:05+04:00' },
      { kind: 'cancelled' },
      { kind: 'diverted', airport: 'SAW' },
      { kind: 'diverted', airport: null },
      { kind: 'gate', from: 'A5', to: 'B12' },
      { kind: 'terminal', from: '1', to: '2' },
    ] as const;
    for (const locale of LOCALES)
      for (const event of events) {
        const m = buildFlightMessage(locale, {
          ...base,
          event,
          compensationUrl: 'https://x.test/c',
          mock: true,
        });
        expect(m.subject + m.text).not.toMatch(/\{\w+\}/);
        expect(m.text).toContain('https://x.test/c');
      }
  });

  it('az delay text', () => {
    const m = buildFlightMessage('az', {
      ...base,
      event: { kind: 'delay', minutes: 45, newTime: '2027-01-05T10:45+04:00', gate: 'B12' },
    });
    expect(m.subject).toBe('J2 8023 gecikir · 45 dəq');
    expect(m.text).toContain('GYD → IST');
    expect(m.text).toContain('10:45');
    expect(m.text).toContain('Çıxış: B12');
    expect(m.linkLabel).toBe('Uçuşa bax');
    expect(flightClock(null)).toBe('');
  });
});

describe('buildBookingChangeMessage', () => {
  it('schedule change, cancellation and resolved', () => {
    for (const locale of LOCALES) {
      const a = buildBookingChangeMessage(locale, {
        kind: 'schedule_change',
        route: 'GYD → IST',
        bookingRef: 'ABC123',
        newFlight: { flight: 'J2 8025', day: '2027-01-05', time: '14:00' },
        url: 'u',
      });
      expect(a.text).toContain('ABC123');
      expect(a.text).toContain('14:00');
      const b = buildBookingChangeMessage(locale, {
        kind: 'cancellation',
        route: 'GYD → IST',
        bookingRef: 'ABC123',
        newFlight: null,
        url: 'u',
      });
      const c = buildBookingChangeMessage(locale, {
        kind: 'resolved',
        route: 'GYD → IST',
        bookingRef: 'ABC123',
        newFlight: null,
        action: 'accepted',
        url: 'u',
      });
      for (const m of [a, b, c]) expect(m.subject + m.text).not.toMatch(/\{\w+\}/);
    }
  });
});
