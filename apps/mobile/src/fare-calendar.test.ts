import { describe, expect, it } from 'vitest';
import {
  alertPrefill,
  createApi,
  createMoreApi,
  fareListRows,
  nearestCalendarNights,
  shiftMonth,
  type FareCalendarCell,
} from './api-core';

const cell = (date: string, priceCents: number | null, inMonth = true): FareCalendarCell => ({
  date,
  day: Number(date.slice(8)),
  inMonth,
  past: false,
  band: priceCents === null ? null : 'mid',
  cheapest: false,
  label: date,
  bandText: null,
  fare:
    priceCents === null
      ? null
      : {
          returnDate: date,
          priceCents,
          priceText: '',
          compactText: '',
          fromText: '',
          rangeText: '',
          detailText: '',
          airline: null,
          transfers: 0,
          flightUrl: 'https://x.test/go',
        },
});

describe('fare calendar (mobile)', () => {
  it('needs a token: no request is sent signed out', async () => {
    const seen: string[] = [];
    const make = (token: string | null) =>
      createMoreApi(
        createApi({
          baseUrl: 'https://x.test',
          getToken: async () => token,
          fetch: async (url) => {
            seen.push(url);
            return new Response(JSON.stringify({ month: '2027-01', weeks: [] }), { status: 200 });
          },
        }).raw,
      );
    await expect(make(null).fareCalendar({ destination: 'TBS' }, 'az')).rejects.toMatchObject({
      status: 401,
    });
    expect(seen).toHaveLength(0);
    await make('tok').fareCalendar(
      { origin: 'GYD', destination: 'GE', nights: 3, month: '2027-01' },
      'en',
    );
    const u = new URL(seen[0] ?? '');
    expect(u.pathname).toBe('/api/v1/fare-calendar');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      destination: 'GE',
      origin: 'GYD',
      month: '2027-01',
      nights: '3',
      locale: 'en',
    });
  });

  it('list rows: priced days of the month by price, or by date', () => {
    const weeks = [
      [
        cell('2026-12-31', 10, false),
        cell('2027-01-01', 300),
        cell('2027-01-02', null),
        cell('2027-01-03', 100),
        cell('2027-01-04', 100),
      ],
    ];
    expect(fareListRows(weeks, 'price').map((c) => c.date)).toEqual([
      '2027-01-03',
      '2027-01-04',
      '2027-01-01',
    ]);
    expect(fareListRows(weeks, 'date').map((c) => c.date)).toEqual([
      '2027-01-01',
      '2027-01-03',
      '2027-01-04',
    ]);
  });

  it('helpers', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(nearestCalendarNights(2)).toBe(3);
    expect(nearestCalendarNights(9)).toBe(10);
  });

  it('alert prefill from the calendar keeps valid values only', () => {
    expect(
      alertPrefill({
        origin: 'gyd',
        destination: 'ge',
        depart: '2027-01-08',
        nights: '7',
        max: '141.2',
      }),
    ).toEqual({
      origin: 'GYD',
      destination: 'GE',
      depart: '2027-01-08',
      nights: 7,
      max: '142',
    });
    expect(
      alertPrefill({ origin: 'G1', destination: 'GEO', depart: 'x', nights: '4', max: '-1' }),
    ).toEqual({
      origin: null,
      destination: null,
      depart: null,
      nights: null,
      max: null,
    });
  });
});

describe('calendar return path after sign-in', () => {
  it('builds the calendar path and accepts only in-app paths', async () => {
    const { calendarAppPath, safeAppPath } = await import('./api-core');
    const path = calendarAppPath({
      origin: 'GYD',
      destination: 'TBS',
      nights: 5,
      month: undefined,
    });
    expect(path).toBe('/calendar?origin=GYD&destination=TBS&nights=5');
    expect(calendarAppPath({})).toBe('/calendar');
    expect(safeAppPath(path)).toBe(path);
    for (const bad of ['https://evil.test', '//evil.test', 'calendar', '/a b', 42, undefined])
      expect(safeAppPath(bad)).toBeNull();
  });
});
