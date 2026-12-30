import { describe, expect, it } from 'vitest';
import {
  addMonths,
  buildFareCalendar,
  destinationCountry,
  fareCalendarDefaultMonth,
  fareCalendarPath,
  nearestCalendarNights,
  parseFareCalendarQuery,
  type FareCell,
} from './fare-calendar';
import { MockFlightProvider, TravelpayoutsFlightProvider, type DayFare } from './providers';

const fare = (date: string, usd: number): DayFare => ({
  date,
  returnDate: date,
  pricePerPersonCents: usd * 100,
  currency: 'USD',
  airline: null,
  transfers: 0,
  bookingUrl: 'https://example.com',
});

const cells = (weeks: FareCell[][]) => weeks.flat();
const cell = (weeks: FareCell[][], date: string) => cells(weeks).find((c) => c.date === date);

describe('buildFareCalendar', () => {
  const today = '2026-12-25';
  const fares = [
    fare('2027-01-04', 100),
    fare('2027-01-05', 100),
    fare('2027-01-06', 150),
    fare('2027-01-07', 200),
    fare('2027-01-08', 250),
    fare('2027-01-09', 300),
    fare('2027-02-01', 10), // other month: ignored
  ];
  const cal = buildFareCalendar('2027-01', fares, today);

  it('returns Monday-first weeks with neighbouring days outside the month', () => {
    expect(cal.weeks.length).toBeGreaterThanOrEqual(5);
    expect(cal.weeks.length).toBeLessThanOrEqual(6);
    for (const w of cal.weeks) expect(w).toHaveLength(7);
    // 1 Jan 2027 is a Friday: Mon 28 Dec … Thu 31 Dec lead in.
    expect(cal.weeks[0]?.[0]?.date).toBe('2026-12-28');
    expect(cal.weeks[0]?.[0]?.inMonth).toBe(false);
    expect(cal.weeks[0]?.[4]).toMatchObject({ date: '2027-01-01', inMonth: true });
    expect(cells(cal.weeks).filter((c) => c.inMonth)).toHaveLength(31);
    // 31 Jan 2027 is a Sunday: no trailing days; the February fare is ignored.
    expect(cal.weeks.at(-1)?.[6]?.date).toBe('2027-01-31');
    expect(cell(cal.weeks, '2027-02-01')).toBeUndefined();
  });

  it('bands follow tertiles; equal minimum days are both cheapest', () => {
    expect(cal.pricedDays).toBe(6);
    expect(cell(cal.weeks, '2027-01-04')).toMatchObject({ band: 'cheap', cheapest: true });
    expect(cell(cal.weeks, '2027-01-05')).toMatchObject({ band: 'cheap', cheapest: true });
    expect(cell(cal.weeks, '2027-01-06')).toMatchObject({ band: 'mid', cheapest: false });
    expect(cell(cal.weeks, '2027-01-07')).toMatchObject({ band: 'mid' });
    expect(cell(cal.weeks, '2027-01-08')).toMatchObject({ band: 'high' });
    expect(cell(cal.weeks, '2027-01-09')).toMatchObject({ band: 'high' });
    expect(cell(cal.weeks, '2027-01-10')).toMatchObject({ fare: null, band: null });
    expect(cal.cheapestCents).toBe(10_000);
  });

  it('with 2 priced days all are mid; past days are marked and get no band', () => {
    const c = buildFareCalendar(
      '2026-12',
      [fare('2026-12-20', 50), fare('2026-12-27', 90), fare('2026-12-30', 120)],
      today,
    );
    expect(c.pricedDays).toBe(2);
    expect(cell(c.weeks, '2026-12-20')).toMatchObject({ past: true, fare: null, band: null });
    expect(cell(c.weeks, '2026-12-27')).toMatchObject({ band: 'mid', cheapest: true });
    expect(cell(c.weeks, '2026-12-30')).toMatchObject({ band: 'mid', cheapest: false });
    expect(cell(c.weeks, '2026-12-25')).toMatchObject({ past: false });
  });

  it('marks the cheapest day even when every bookable day costs the same', () => {
    const one = buildFareCalendar('2027-01', [fare('2027-01-04', 80)], today);
    expect(cell(one.weeks, '2027-01-04')).toMatchObject({ cheapest: true });
    expect(one.cheapestCents).toBe(8_000);
    const empty = buildFareCalendar('2027-01', [], today);
    expect(empty.pricedDays).toBe(0);
    expect(empty.cheapestCents).toBeNull();
    expect(cells(empty.weeks).some((c) => c.cheapest)).toBe(false);
  });

  it('month end: the last bookable days at one price are all cheapest (30 Dec 2026)', () => {
    const c = buildFareCalendar(
      '2026-12',
      [fare('2026-12-28', 60), fare('2026-12-30', 77), fare('2026-12-31', 77)],
      '2026-12-30',
    );
    expect(c.pricedDays).toBe(2);
    expect(c.cheapestCents).toBe(7_700);
    expect(cell(c.weeks, '2026-12-28')).toMatchObject({ past: true, cheapest: false });
    expect(cell(c.weeks, '2026-12-30')).toMatchObject({ band: 'mid', cheapest: true });
    expect(cell(c.weeks, '2026-12-31')).toMatchObject({ band: 'mid', cheapest: true });
    // The API contract the clients rely on: every marked day is at cheapestCents.
    const marked = cells(c.weeks).filter((x) => x.cheapest);
    expect(marked.every((x) => x.fare?.pricePerPersonCents === c.cheapestCents)).toBe(true);
  });
});

describe('fare calendar query', () => {
  const today = '2026-12-25';
  it('defaults: GYD, 7 nights; country codes map to their airport', () => {
    // 25 Dec: only 7 bookable days left, so January opens.
    expect(parseFareCalendarQuery({ destination: 'ge' }, today)).toEqual({
      ok: true,
      query: { origin: 'GYD', destination: 'TBS', countryCode: 'GE', month: '2027-01', nights: 7 },
    });
    expect(parseFareCalendarQuery({ destination: 'ge' }, '2026-12-10')).toMatchObject({
      ok: true,
      query: { month: '2026-12' },
    });
    expect(parseFareCalendarQuery({ destination: 'TBS', nights: '3' }, today)).toMatchObject({
      ok: true,
      query: { nights: 3 },
    });
  });

  it('refuses unknown destinations, other lengths and months outside the 12', () => {
    expect(parseFareCalendarQuery({ destination: 'XXX' }, today)).toMatchObject({
      ok: false,
      code: 'destination_invalid',
    });
    expect(parseFareCalendarQuery({ destination: 'TBS', nights: '4' }, today)).toMatchObject({
      ok: false,
      field: 'nights',
    });
    expect(parseFareCalendarQuery({ destination: 'TBS', month: '2026-11' }, today)).toMatchObject({
      ok: false,
      code: 'month_out_of_range',
    });
    expect(parseFareCalendarQuery({ destination: 'TBS', month: '2027-11' }, today)).toMatchObject({
      ok: true,
    });
    // Near the month end the calendar opens January, so December 2027 stays reachable.
    expect(parseFareCalendarQuery({ destination: 'TBS', month: '2027-12' }, today)).toMatchObject({
      ok: true,
    });
    expect(parseFareCalendarQuery({ destination: 'TBS', month: '2028-01' }, today)).toMatchObject({
      ok: false,
      code: 'month_out_of_range',
    });
    expect(
      parseFareCalendarQuery({ destination: 'TBS', month: '2027-12' }, '2026-12-05'),
    ).toMatchObject({ ok: false, code: 'month_out_of_range' });
    expect(parseFareCalendarQuery({ origin: 'TBS', destination: 'GE' }, today)).toMatchObject({
      ok: false,
      code: 'same_route',
    });
    expect(parseFareCalendarQuery({ origin: 'G1', destination: 'GE' }, today)).toMatchObject({
      ok: false,
      field: 'origin',
    });
  });

  it('default month: next month when fewer than 10 bookable days are left', () => {
    expect(fareCalendarDefaultMonth('2026-12-22')).toBe('2026-12'); // 10 days left
    expect(fareCalendarDefaultMonth('2026-12-23')).toBe('2027-01'); // 9 days left
    expect(fareCalendarDefaultMonth('2027-02-20')).toBe('2027-03'); // 9 days left
    expect(fareCalendarDefaultMonth('2027-02-01')).toBe('2027-02');
  });

  it('helpers', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 11)).toBe('2027-11');
    expect(destinationCountry('TBS')).toBe('GE');
    expect(destinationCountry('ZZZ')).toBeNull();
    expect(nearestCalendarNights(5)).toBe(5);
    expect(nearestCalendarNights(2)).toBe(3);
    expect(nearestCalendarNights(30)).toBe(14);
    expect(fareCalendarPath('az', { origin: 'GYD', destination: 'TBS', nights: 7 })).toBe(
      '/az/calendar?from=GYD&to=TBS&nights=7',
    );
    expect(fareCalendarPath('az', { origin: 'GYD', destination: 'TBS', nights: 9 })).toBe(
      '/az/calendar?from=GYD&to=TBS&nights=10&asked=9',
    );
  });
});

describe('MockFlightProvider.cheapestByDay', () => {
  const q = { origin: 'GYD', destination: 'TBS', month: '2027-01', nights: 7, currency: 'USD' };
  it('is stable, at most one fare per day, with some empty days', async () => {
    const p = new MockFlightProvider();
    const a = await p.cheapestByDay(q);
    expect(await p.cheapestByDay(q)).toEqual(a);
    expect(a.length).toBeGreaterThan(15);
    expect(a.length).toBeLessThan(31);
    expect(new Set(a.map((f) => f.date)).size).toBe(a.length);
    for (const f of a) {
      expect(f.date.startsWith('2027-01')).toBe(true);
      expect(f.returnDate).toBe(
        new Date(Date.parse(`${f.date}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10),
      );
    }
    expect(await p.cheapestByDay({ ...q, destination: 'GYD' })).toEqual([]);
  });
});

describe('TravelpayoutsFlightProvider.cheapestByDay (recorded response)', () => {
  const data = [
    {
      origin: 'BAK',
      destination: 'TBS',
      price: 120,
      airline: 'J2',
      departure_at: '2027-01-08T07:00:00+04:00',
      return_at: '2027-01-15T09:00:00+04:00',
      transfers: 0,
      link: '/search/a',
    },
    {
      origin: 'BAK',
      destination: 'TBS',
      price: 95,
      airline: 'A9',
      departure_at: '2027-01-08T19:00:00+04:00',
      return_at: '2027-01-15T21:00:00+04:00',
      transfers: 1,
      return_transfers: 0,
      link: '/search/b',
    },
    {
      origin: 'BAK',
      destination: 'TBS',
      price: 60,
      departure_at: '2027-01-08T07:00:00+04:00',
      return_at: '2027-01-11T09:00:00+04:00',
    }, // 3 nights: other length
    {
      origin: 'BAK',
      destination: 'TBS',
      price: 140,
      departure_at: '2027-01-20T07:00:00+04:00',
      return_at: '2027-01-27T09:00:00+04:00',
    },
    { origin: 'BAK', destination: 'TBS', price: 70, departure_at: '2027-01-21T07:00:00+04:00' }, // one way
    {
      origin: 'BAK',
      destination: 'TBS',
      price: 50,
      departure_at: '2027-02-01T07:00:00+04:00',
      return_at: '2027-02-08T09:00:00+04:00',
    }, // other month
  ];

  it('keeps fares of the chosen length, the cheapest per date, in one request', async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => ({ success: true, data }) };
    };
    const p = new TravelpayoutsFlightProvider('token', fetchImpl);
    const fares = await p.cheapestByDay({
      origin: 'GYD',
      destination: 'TBS',
      month: '2027-01',
      nights: 7,
      currency: 'USD',
    });
    expect(urls).toHaveLength(1);
    const u = new URL(urls[0] ?? '');
    expect(u.searchParams.get('departure_at')).toBe('2027-01');
    expect(u.searchParams.get('one_way')).toBe('false');
    expect(fares).toEqual([
      {
        date: '2027-01-08',
        returnDate: '2027-01-15',
        pricePerPersonCents: 9500,
        currency: 'USD',
        airline: 'A9',
        transfers: 1,
        bookingUrl: 'https://www.aviasales.com/search/b',
      },
      expect.objectContaining({ date: '2027-01-20', pricePerPersonCents: 14_000 }),
    ]);
  });

  it('HTTP errors throw', async () => {
    const p = new TravelpayoutsFlightProvider('token', async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
    }));
    await expect(
      p.cheapestByDay({
        origin: 'GYD',
        destination: 'TBS',
        month: '2027-01',
        nights: 7,
        currency: 'USD',
      }),
    ).rejects.toThrow('HTTP 500');
  });
});
