import { describe, expect, it } from 'vitest';
import {
  addMonthsClamped,
  checkCountry,
  checkTrip,
  duePassportReminder,
  earlierPassportSteps,
  isCalendarDay,
  latestAllowedDay,
  monthsLeft,
  parsePassportExpiry,
  passportOverview,
  passportToday,
  requiredUntil,
  type PassportRuleLike,
} from './validity';

const schengen: PassportRuleLike = { destinationCode: 'DE', basis: 'departure', extraMonths: 3 };
const uae: PassportRuleLike = { destinationCode: 'AE', basis: 'arrival', extraMonths: 6 };
const uk: PassportRuleLike = { destinationCode: 'GB', basis: 'departure', extraMonths: 0 };
const today = '2027-01-10';

describe('calendar days and month arithmetic', () => {
  it('accepts only real days', () => {
    expect(isCalendarDay('2027-02-28')).toBe(true);
    expect(isCalendarDay('2028-02-29')).toBe(true);
    expect(isCalendarDay('2027-02-29')).toBe(false);
    expect(isCalendarDay('2027-02-30')).toBe(false);
    expect(isCalendarDay('2027-13-01')).toBe(false);
    expect(isCalendarDay('abc')).toBe(false);
    expect(isCalendarDay(20270101)).toBe(false);
  });

  it('clamps month ends both ways, leap years included', () => {
    expect(addMonthsClamped('2027-08-31', 6)).toBe('2028-02-29');
    expect(addMonthsClamped('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonthsClamped('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsClamped('2028-02-29', 12)).toBe('2029-02-28');
    expect(addMonthsClamped('2027-03-31', -1)).toBe('2027-02-28');
    expect(addMonthsClamped('2028-03-31', -1)).toBe('2028-02-29');
    expect(addMonthsClamped('2027-01-15', -3)).toBe('2026-10-15');
    expect(addMonthsClamped('2027-12-15', 0)).toBe('2027-12-15');
  });

  it('latest allowed day is the largest day that still fits after clamping', () => {
    // Aug 31 + 6 = Feb 28 (2027 is not a leap year), so Aug 28..31 all fit a Feb 28 expiry.
    expect(latestAllowedDay('2027-02-28', 6)).toBe('2026-08-31');
    expect(latestAllowedDay('2028-02-29', 6)).toBe('2027-08-31');
    expect(latestAllowedDay('2028-02-28', 6)).toBe('2027-08-28');
    expect(latestAllowedDay('2027-08-10', 3)).toBe('2027-05-10');
    expect(latestAllowedDay('2027-08-10', 0)).toBe('2027-08-10');
  });

  it('months left', () => {
    expect(monthsLeft('2027-01-10', '2027-12-15')).toBe(11);
    expect(monthsLeft('2027-01-10', '2027-02-09')).toBe(0);
    expect(monthsLeft('2027-01-31', '2027-02-28')).toBe(1);
    expect(monthsLeft('2027-01-10', '2026-12-01')).toBe(0);
  });

  it('today is the Asia/Baku day (UTC+4)', () => {
    expect(passportToday(new Date('2027-03-14T19:59:00Z'))).toBe('2027-03-14');
    expect(passportToday(new Date('2027-03-14T20:00:00Z'))).toBe('2027-03-15');
  });
});

describe('expiry field parsing', () => {
  it('empty clears, real days within 15 years pass, past days allowed', () => {
    expect(parsePassportExpiry('', today)).toEqual({ ok: true, value: null });
    expect(parsePassportExpiry(null, today)).toEqual({ ok: true, value: null });
    expect(parsePassportExpiry(' 2027-08-15 ', today)).toEqual({ ok: true, value: '2027-08-15' });
    expect(parsePassportExpiry('2020-05-01', today)).toEqual({ ok: true, value: '2020-05-01' });
    expect(parsePassportExpiry('2042-01-10', today)).toEqual({ ok: true, value: '2042-01-10' });
  });
  it('rejects impossible, malformed, too old or too far days (AC3)', () => {
    for (const bad of ['2027-02-30', 'abc', '15.08.2027', '1999-12-31', '2042-01-11', 5]) {
      expect(parsePassportExpiry(bad, today).ok).toBe(false);
    }
  });
});

describe('checkTrip (AC4)', () => {
  const trip = { start: '2027-05-01', end: '2027-05-10', today };
  it('Schengen departure + 3', () => {
    expect(requiredUntil(schengen, { arrival: trip.start, departure: trip.end })).toBe(
      '2027-08-10',
    );
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-08-09' })).toEqual({
      status: 'fails',
      requiredUntil: '2027-08-10',
    });
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-08-10' })).toMatchObject({
      status: 'tight',
      marginDays: 0,
    });
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-09-09' })).toMatchObject({
      status: 'tight',
      marginDays: 30,
    });
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-09-20' })).toMatchObject({
      status: 'ok',
      requiredUntil: '2027-08-10',
    });
  });
  it('arrival basis uses the arrival day, not the departure day', () => {
    const t = { start: '2027-03-01', end: '2027-03-20', today };
    expect(checkTrip({ ...t, rule: uae, expiresOn: '2027-08-31' })).toMatchObject({
      status: 'fails',
      requiredUntil: '2027-09-01',
    });
    expect(checkTrip({ ...t, rule: uae, expiresOn: '2027-09-01' }).status).toBe('tight');
    // Same expiry with a departure rule of 6 months would need 2027-09-20.
    expect(
      checkTrip({ ...t, rule: { ...uae, basis: 'departure' }, expiresOn: '2027-09-01' }),
    ).toMatchObject({ status: 'fails', requiredUntil: '2027-09-20' });
  });
  it('month-end clamp on the required day', () => {
    const t = { start: '2027-08-20', end: '2027-08-31', today };
    expect(
      checkTrip({ ...t, rule: { ...uae, basis: 'departure' }, expiresOn: '2028-02-29' }),
    ).toMatchObject({ status: 'tight', requiredUntil: '2028-02-29' });
  });
  it('whole-stay rule (departure + 0)', () => {
    expect(checkTrip({ ...trip, rule: uk, expiresOn: '2027-05-10' }).status).toBe('tight');
  });
  it('facts win over rules; missing rules never give ok (AC5)', () => {
    expect(checkTrip({ ...trip, rule: null, expiresOn: '2027-05-05' }).status).toBe(
      'ends_during_trip',
    );
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-05-05' }).status).toBe(
      'ends_during_trip',
    );
    expect(checkTrip({ ...trip, rule: null, expiresOn: '2030-01-01' })).toEqual({
      status: 'no_rule',
    });
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: '2027-01-09' }).status).toBe('expired');
    expect(checkTrip({ ...trip, rule: null, expiresOn: '2027-01-09' }).status).toBe('expired');
    expect(checkTrip({ ...trip, rule: schengen, expiresOn: null })).toEqual({
      status: 'no_expiry',
    });
    // Expires on the last day of the trip: not "during".
    expect(checkTrip({ ...trip, rule: null, expiresOn: '2027-05-10' }).status).toBe('no_rule');
  });
  it('ID card rules add idCardOk on failures only (AC10)', () => {
    const tr: PassportRuleLike = { ...schengen, destinationCode: 'TR', idCardAccepted: true };
    expect(checkTrip({ ...trip, rule: tr, expiresOn: '2027-08-09' })).toMatchObject({
      status: 'fails',
      idCardOk: true,
    });
    expect(checkTrip({ ...trip, rule: tr, expiresOn: '2027-05-05' })).toMatchObject({
      status: 'ends_during_trip',
      idCardOk: true,
    });
    expect(checkTrip({ ...trip, rule: tr, expiresOn: '2028-01-01' }).idCardOk).toBeUndefined();
  });
});

describe('checkCountry and overview', () => {
  it('blocked / soon / ok by the latest day', () => {
    // Expiry 2027-03-01: UAE latest arrival 2026-09-01 (past) → blocked.
    expect(checkCountry({ expiresOn: '2027-03-01', rule: uae, today })).toEqual({
      status: 'blocked',
      latestDay: '2026-09-01',
    });
    // Schengen latest departure 2026-12-01 → blocked; UK latest 2027-03-01 → soon (50 days).
    expect(checkCountry({ expiresOn: '2027-03-01', rule: schengen, today }).status).toBe('blocked');
    expect(checkCountry({ expiresOn: '2027-03-01', rule: uk, today })).toEqual({
      status: 'soon',
      latestDay: '2027-03-01',
    });
    expect(checkCountry({ expiresOn: '2029-03-01', rule: uae, today }).status).toBe('ok');
    expect(checkCountry({ expiresOn: '2029-03-01', rule: null, today })).toEqual({
      status: 'no_rule',
    });
    expect(checkCountry({ expiresOn: '2027-01-09', rule: uae, today }).status).toBe('expired');
    expect(checkCountry({ expiresOn: null, rule: uae, today }).status).toBe('no_expiry');
    // Latest day equal to today is still allowed.
    expect(checkCountry({ expiresOn: '2027-04-10', rule: schengen, today })).toEqual({
      status: 'soon',
      latestDay: today,
    });
  });
  it('soon boundary at 90 days', () => {
    expect(checkCountry({ expiresOn: '2027-04-10', rule: uk, today }).status).toBe('soon'); // 90
    expect(checkCountry({ expiresOn: '2027-04-11', rule: uk, today }).status).toBe('ok'); // 91
  });
  it('overview splits verified rules (AC6)', () => {
    const o = passportOverview('2027-03-01', [uae, schengen, uk], today);
    expect(o.status).toBe('blocked');
    expect(o.blocked.map((b) => b.rule.destinationCode)).toEqual(['AE', 'DE']);
    expect(o.soon.map((b) => b.rule.destinationCode)).toEqual(['GB']);
    expect(o.monthsLeft).toBe(1);
    expect(passportOverview(null, [uae], today).status).toBe('no_expiry');
    expect(passportOverview('2026-01-01', [uae], today)).toMatchObject({
      status: 'expired',
      blocked: [],
    });
    expect(passportOverview('2035-01-01', [uae], today)).toMatchObject({ status: 'ok', soon: [] });
  });
});

describe('duePassportReminder (AC11)', () => {
  const base = { expiresOn: '2027-12-15', setDay: '2026-12-27', sent: new Set<string>() };
  it('9, 6 and 3 months on their days', () => {
    expect(duePassportReminder({ ...base, today: '2027-03-14' })).toBeNull();
    expect(duePassportReminder({ ...base, today: '2027-03-15' })).toBe('9');
    expect(duePassportReminder({ ...base, today: '2027-03-15', sent: new Set(['9']) })).toBeNull();
    expect(duePassportReminder({ ...base, today: '2027-06-15', sent: new Set(['9']) })).toBe('6');
    expect(duePassportReminder({ ...base, today: '2027-09-15', sent: new Set(['9', '6']) })).toBe(
      '3',
    );
  });
  it('late after downtime, but never an earlier step once a later one is due', () => {
    expect(duePassportReminder({ ...base, today: '2027-07-01', sent: new Set(['9']) })).toBe('6');
    expect(duePassportReminder({ ...base, today: '2027-07-01' })).toBe('6');
    expect(earlierPassportSteps('6')).toEqual(['9']);
    expect(earlierPassportSteps('3')).toEqual(['9', '6']);
    expect(earlierPassportSteps('9')).toEqual([]);
  });
  it('steps already passed when the date was set are skipped', () => {
    const late = { ...base, setDay: '2027-07-15' };
    expect(duePassportReminder({ ...late, today: '2027-07-15' })).toBeNull();
    expect(duePassportReminder({ ...late, today: '2027-08-01' })).toBeNull();
    expect(duePassportReminder({ ...late, today: '2027-09-15' })).toBe('3');
    // Set on the step day itself: that step is skipped.
    expect(duePassportReminder({ ...base, setDay: '2027-03-15', today: '2027-03-15' })).toBeNull();
  });
  it('nothing on or after expiry', () => {
    expect(duePassportReminder({ ...base, today: '2027-12-15' })).toBeNull();
    expect(duePassportReminder({ ...base, today: '2028-01-01' })).toBeNull();
  });
  it('month-end expiry: step days clamp (Aug 31 − 6 → Feb 28/29)', () => {
    const b = { expiresOn: '2027-08-31', setDay: '2026-01-01', sent: new Set<string>() };
    expect(duePassportReminder({ ...b, today: '2027-02-27', sent: new Set(['9']) })).toBeNull();
    expect(duePassportReminder({ ...b, today: '2027-02-28', sent: new Set(['9']) })).toBe('6');
    expect(duePassportReminder({ ...b, today: '2027-05-31', sent: new Set(['9', '6']) })).toBe('3');
  });
});
