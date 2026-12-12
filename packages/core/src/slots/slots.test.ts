import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import {
  MockAppointmentAvailabilityProvider,
  checkReportLimits,
  createAvailabilityProvider,
  isReportVisible,
  shouldNotifyWatcher,
  slotReportSchema,
} from './slots';

const now = new Date('2027-01-04T10:00:00Z');
const base = {
  passportCountryCode: 'az',
  destinationCode: 'de',
  slotDate: '2027-01-20',
  slotTime: '',
  centre: '',
};

describe('slotReportSchema', () => {
  it('accepts a minimal report', () => {
    const r = parseForm(slotReportSchema(now), base);
    expect(r.ok && r.data).toEqual({
      passportCountryCode: 'AZ',
      destinationCode: 'DE',
      slotDate: '2027-01-20',
      slotTime: null,
      centre: null,
    });
  });
  it('rejects past and far-future dates and bad times', () => {
    expect(
      parseForm(slotReportSchema(now), { ...base, slotDate: '2027-01-01', slotTime: '9:00' }),
    ).toEqual({
      ok: false,
      errors: { slotDate: 'pastDate', slotTime: 'time' },
    });
    expect(parseForm(slotReportSchema(now), { ...base, slotDate: '2029-01-01' })).toEqual({
      ok: false,
      errors: { slotDate: 'farDate' },
    });
  });
  it('never lets links into the centre text', () => {
    for (const centre of ['https://evil.test', 'www.x.y', 'go to fakevfs.com', 'a@b', '<b>']) {
      expect(parseForm(slotReportSchema(now), { ...base, centre })).toEqual({
        ok: false,
        errors: { centre: 'noLinks' },
      });
    }
    const ok = parseForm(slotReportSchema(now), { ...base, centre: '  Bakı   mərkəz ' });
    expect(ok.ok && ok.data.centre).toBe('Bakı mərkəz');
  });
});

describe('checkReportLimits', () => {
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  it('limits per day and per destination', () => {
    expect(checkReportLimits([], 'DE', now)).toBeNull();
    expect(checkReportLimits([{ destinationCode: 'DE', createdAt: ago(10) }], 'DE', now)).toBe(
      'tooSoon',
    );
    expect(
      checkReportLimits([{ destinationCode: 'IT', createdAt: ago(10) }], 'DE', now),
    ).toBeNull();
    const five = Array.from({ length: 5 }, (_, i) => ({
      destinationCode: 'IT',
      createdAt: ago(60 + i),
    }));
    expect(checkReportLimits(five, 'DE', now)).toBe('dailyLimit');
    const old = five.map((r) => ({ ...r, createdAt: ago(25 * 60) }));
    expect(checkReportLimits(old, 'DE', now)).toBeNull();
  });
});

describe('isReportVisible', () => {
  const r = { slotDate: new Date('2027-01-20'), createdAt: now, confirmCount: 0, goneCount: 0 };
  it('hides stale, past and community-rejected reports', () => {
    expect(isReportVisible(r, now)).toBe(true);
    expect(
      isReportVisible({ ...r, createdAt: new Date(now.getTime() - 73 * 3_600_000) }, now),
    ).toBe(false);
    expect(isReportVisible({ ...r, slotDate: new Date('2027-01-01') }, now)).toBe(false);
    expect(isReportVisible({ ...r, goneCount: 1 }, now)).toBe(true);
    expect(isReportVisible({ ...r, goneCount: 2 }, now)).toBe(false);
    expect(isReportVisible({ ...r, goneCount: 2, confirmCount: 3 }, now)).toBe(true);
  });
});

describe('shouldNotifyWatcher', () => {
  it('throttles to one notification per 30 minutes', () => {
    expect(shouldNotifyWatcher(null, now)).toBe(true);
    expect(shouldNotifyWatcher(new Date(now.getTime() - 10 * 60_000), now)).toBe(false);
    expect(shouldNotifyWatcher(new Date(now.getTime() - 30 * 60_000), now)).toBe(true);
  });
});

describe('availability provider', () => {
  it('is off by default and refuses unknown sources', async () => {
    expect(createAvailabilityProvider({})).toBeNull();
    expect(() => createAvailabilityProvider({ APPOINTMENT_PROVIDER: 'vfs-scraper' })).toThrow(
      /official API/,
    );
    const mock = new MockAppointmentAvailabilityProvider({
      'AZ-DE': [{ slotDate: '2027-01-20', slotTime: '10:30', centre: 'Baku' }],
    });
    expect(await mock.getAvailableSlots('AZ', 'DE')).toHaveLength(1);
    expect(await mock.getAvailableSlots('AZ', 'IT')).toEqual([]);
  });
});
