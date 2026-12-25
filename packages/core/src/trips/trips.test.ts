import { describe, expect, it } from 'vitest';
import { FREE, PREMIUM } from '../billing/plans';
import { parseForm } from '../admin/admin';
import {
  TRIP_NOTES_MAX,
  canAddUpcomingTrip,
  countdown,
  isUpcomingTrip,
  partnerLinkTarget,
  tripInputSchema,
  tripLength,
  tripSettingsSchema,
} from './trips';

const TODAY = '2026-12-27';
const base = {
  destinationCode: 'ge',
  originAirport: 'gyd',
  startDate: '2027-01-08',
  endDate: '2027-01-10',
  travelers: '2',
  style: 'standard',
};
const parse = (over: Record<string, unknown> = {}, create = true) =>
  parseForm(tripInputSchema(TODAY, { create }), { ...base, ...over });

describe('countdown', () => {
  it('counts days before the start, then today / ongoing / ended', () => {
    expect(countdown('2027-01-08', '2027-01-10', '2026-12-27')).toEqual({
      kind: 'upcoming',
      days: 12,
    });
    expect(countdown('2027-01-08', '2027-01-10', '2027-01-07')).toEqual({
      kind: 'upcoming',
      days: 1,
    });
    expect(countdown('2027-01-08', '2027-01-10', '2027-01-08')).toEqual({ kind: 'today' });
    expect(countdown('2027-01-08', '2027-01-10', '2027-01-09')).toEqual({ kind: 'ongoing' });
    expect(countdown('2027-01-08', '2027-01-10', '2027-01-10')).toEqual({ kind: 'ongoing' });
    expect(countdown('2027-01-08', '2027-01-10', '2027-01-11')).toEqual({ kind: 'ended' });
  });

  it('a day trip is today on its day and ended the day after', () => {
    expect(countdown('2027-01-08', '2027-01-08', '2027-01-08')).toEqual({ kind: 'today' });
    expect(countdown('2027-01-08', '2027-01-08', '2027-01-09')).toEqual({ kind: 'ended' });
  });

  it('upcoming means the last day has not passed', () => {
    expect(isUpcomingTrip('2027-01-10', '2027-01-10')).toBe(true);
    expect(isUpcomingTrip('2027-01-10', '2027-01-11')).toBe(false);
    expect(tripLength('2027-01-08', '2027-01-10')).toEqual({ nights: 2, days: 3 });
  });
});

describe('trip limits', () => {
  it('free plan: 3 upcoming trips, Premium: 30 (from FREE / PREMIUM)', () => {
    expect(FREE.maxUpcomingTrips).toBe(3);
    expect(PREMIUM.maxUpcomingTrips).toBe(30);
    expect(canAddUpcomingTrip(2, FREE)).toBe(true);
    expect(canAddUpcomingTrip(3, FREE)).toBe(false);
    expect(canAddUpcomingTrip(29, PREMIUM)).toBe(true);
    expect(canAddUpcomingTrip(30, PREMIUM)).toBe(false);
  });
});

describe('tripInputSchema', () => {
  it('normalises a valid trip', () => {
    const r = parse({ notes: '  Take the adapter  ' });
    expect(r.ok && r.data).toMatchObject({
      destinationCode: 'GE',
      originAirport: 'GYD',
      travelers: 2,
      style: 'standard',
      flightUrl: null,
      notes: 'Take the adapter',
    });
  });

  it('rejects end before start, more than 30 nights, 10 travellers and long notes', () => {
    expect(parse({ endDate: '2027-01-07' })).toMatchObject({
      ok: false,
      errors: { endDate: 'end_before_start' },
    });
    expect(parse({ endDate: '2027-02-08' })).toMatchObject({
      ok: false,
      errors: { endDate: 'too_long' },
    });
    expect(parse({ endDate: '2027-02-07' }).ok).toBe(true); // exactly 30 nights
    expect(parse({ travelers: 10 })).toMatchObject({
      ok: false,
      errors: { travelers: 'travelers_invalid' },
    });
    expect(parse({ notes: 'x'.repeat(TRIP_NOTES_MAX + 1) })).toMatchObject({
      ok: false,
      errors: { notes: 'notes_too_long' },
    });
    expect(parse({ notes: 'x'.repeat(TRIP_NOTES_MAX) }).ok).toBe(true);
    expect(parse({ style: 'luxury' })).toMatchObject({
      ok: false,
      errors: { style: 'style_invalid' },
    });
    expect(parse({ originAirport: 'BA' })).toMatchObject({
      ok: false,
      errors: { originAirport: 'origin_invalid' },
    });
  });

  it('rejects a past start on create only', () => {
    expect(parse({ startDate: '2026-12-26', endDate: '2026-12-28' })).toMatchObject({
      ok: false,
      errors: { startDate: 'date_in_past' },
    });
    expect(parse({ startDate: '2026-12-27', endDate: '2026-12-28' }).ok).toBe(true);
    expect(parse({ startDate: '2026-12-20', endDate: '2026-12-28' }, false).ok).toBe(true);
  });

  it('accepts partner URLs (raw or via /go) and refuses other hosts', () => {
    const go = `/go?${new URLSearchParams({ p: 'travelpayouts', k: 'flight', d: 'GE', u: 'https://www.aviasales.com/search/GYD0801TBS1' })}`;
    const ok = parse({ flightUrl: go, hotelUrl: 'https://search.hotellook.com/?x=1' });
    expect(ok.ok && ok.data.flightUrl).toBe('https://www.aviasales.com/search/GYD0801TBS1');
    expect(ok.ok && ok.data.hotelUrl).toBe('https://search.hotellook.com/?x=1');
    expect(parse({ flightUrl: 'https://evil.test/x' })).toMatchObject({
      ok: false,
      errors: { flightUrl: 'url_invalid' },
    });
    expect(parse({ hotelUrl: 'http://www.aviasales.com/x' })).toMatchObject({
      ok: false,
      errors: { hotelUrl: 'url_invalid' },
    });
    expect(parse({ flightUrl: '/go?p=x&u=https%3A%2F%2Fevil.test%2F' }).ok).toBe(false);
  });
});

describe('partnerLinkTarget', () => {
  it('finds the provider by host and strips nothing else', () => {
    expect(partnerLinkTarget('https://example.com/flight?a=1')).toEqual({
      provider: 'mock',
      url: 'https://example.com/flight?a=1',
    });
    expect(partnerLinkTarget('https://user:pw@aviasales.com/')).toBeNull();
    expect(partnerLinkTarget('not a url at all ::')).toBeNull();
  });
});

describe('tripSettingsSchema', () => {
  it('takes known switches and 3 or 4 price days only', () => {
    expect(tripSettingsSchema.safeParse({ flightBought: true, priceEveryDays: 4 }).success).toBe(
      true,
    );
    expect(tripSettingsSchema.safeParse({ priceEveryDays: 5 }).success).toBe(false);
    expect(tripSettingsSchema.safeParse({ flightBought: 'yes' }).success).toBe(false);
    expect(tripSettingsSchema.safeParse({ userId: 'x' }).success).toBe(false);
  });
});
