import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import { nextReminderRun, reminderInputSchema, zonedTimeToUtc } from './schedule';

const iso = (d: Date | null) => d?.toISOString();

describe('zonedTimeToUtc', () => {
  it('handles fixed-offset zones', () => {
    expect(iso(zonedTimeToUtc(2027, 1, 4, 9, 0, 'Asia/Baku'))).toBe('2027-01-04T05:00:00.000Z');
    expect(iso(zonedTimeToUtc(2027, 1, 4, 9, 0, 'UTC'))).toBe('2027-01-04T09:00:00.000Z');
  });
  it('handles daylight saving time', () => {
    expect(iso(zonedTimeToUtc(2027, 1, 15, 9, 0, 'Europe/Berlin'))).toBe(
      '2027-01-15T08:00:00.000Z',
    );
    expect(iso(zonedTimeToUtc(2027, 7, 15, 9, 0, 'Europe/Berlin'))).toBe(
      '2027-07-15T07:00:00.000Z',
    );
  });
  it('moves a non-existent spring-forward time past the gap', () => {
    // 2027-03-28 02:30 does not exist in Berlin (clocks jump 02:00 → 03:00)
    const d = zonedTimeToUtc(2027, 3, 28, 2, 30, 'Europe/Berlin');
    expect(d.getTime()).toBeGreaterThanOrEqual(Date.parse('2027-03-28T01:00:00Z'));
    expect(d.getTime()).toBeLessThanOrEqual(Date.parse('2027-03-28T01:30:00Z'));
  });
});

describe('nextReminderRun', () => {
  // 2027-01-04 is a Monday
  const mondayMorningBaku = new Date('2027-01-04T04:00:00Z'); // 08:00 in Baku

  it('fires later the same day when the time has not passed', () => {
    expect(iso(nextReminderRun([1], '09:00', 'Asia/Baku', mondayMorningBaku))).toBe(
      '2027-01-04T05:00:00.000Z',
    );
  });
  it('goes to next week when today’s time has passed', () => {
    const after = new Date('2027-01-04T05:00:00Z'); // exactly 09:00 → strictly after
    expect(iso(nextReminderRun([1], '09:00', 'Asia/Baku', after))).toBe('2027-01-11T05:00:00.000Z');
  });
  it('picks the nearest of several days', () => {
    expect(iso(nextReminderRun([3, 5], '20:30', 'Asia/Baku', mondayMorningBaku))).toBe(
      '2027-01-06T16:30:00.000Z',
    );
  });
  it('uses the local date of the zone, not UTC', () => {
    // Sunday 23:30 UTC = Monday 03:30 in Baku → Monday 09:00 Baku is the same day
    const after = new Date('2027-01-03T23:30:00Z');
    expect(iso(nextReminderRun([1], '09:00', 'Asia/Baku', after))).toBe('2027-01-04T05:00:00.000Z');
  });
  it('returns null for bad input', () => {
    expect(nextReminderRun([], '09:00', 'UTC', mondayMorningBaku)).toBeNull();
    expect(nextReminderRun([1], '9am', 'UTC', mondayMorningBaku)).toBeNull();
  });
});

describe('reminderInputSchema', () => {
  const base = {
    passportCountryCode: 'az',
    destinationCode: 'de',
    daysOfWeek: ['1', '5', '1'],
    timeOfDay: '09:00',
    timezone: 'Asia/Baku',
    channels: ['telegram'],
  };
  it('normalizes days', () => {
    const r = parseForm(reminderInputSchema, base);
    expect(r.ok && r.data.daysOfWeek).toEqual([1, 5]);
  });
  it('rejects empty days, bad time, unknown zone and no channel', () => {
    const r = parseForm(reminderInputSchema, {
      ...base,
      daysOfWeek: [],
      timeOfDay: '25:00',
      timezone: 'Mars/Base',
      channels: [],
    });
    expect(r).toEqual({
      ok: false,
      errors: { daysOfWeek: 'days', timeOfDay: 'time', timezone: 'timezone', channels: 'channels' },
    });
  });
});
