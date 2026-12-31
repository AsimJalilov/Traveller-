import { describe, expect, it } from 'vitest';
import {
  PLAN_MAX_ITEMS_PER_DAY,
  PLAN_MAX_ITEMS_PER_TRIP,
  PLAN_ROUTE_MAX_STOPS,
  dayRouteUrl,
  groupPlan,
  moveOptions,
  moveWithinDay,
  orderDay,
  parsePlanItem,
  placeMapsUrl,
  planCapError,
  planDays,
  planMoveSchema,
} from './day-plan';

const item = (id: string, position: number, startTime: string | null = null, day = 1) => ({
  id,
  position,
  startTime,
  day: day as number | null,
});
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('planDays', () => {
  it('derives Day 1 … N with dates, end inclusive', () => {
    expect(planDays('2027-01-05', '2027-01-08')).toEqual([
      { day: 1, date: '2027-01-05' },
      { day: 2, date: '2027-01-06' },
      { day: 3, date: '2027-01-07' },
      { day: 4, date: '2027-01-08' },
    ]);
    expect(planDays('2027-01-05', '2027-01-05')).toHaveLength(1);
    expect(planDays('2027-02-27', '2027-03-02').map((d) => d.date)).toEqual([
      '2027-02-27',
      '2027-02-28',
      '2027-03-01',
      '2027-03-02',
    ]);
  });
});

describe('groupPlan (move to Plansız)', () => {
  it('puts items without a day or past the trip length in Plansız', () => {
    const items = [item('a', 0, null, 1), item('b', 0, null, 4), item('c', 1, null, 2)];
    const long = groupPlan(items, '2027-01-05', '2027-01-08');
    expect(long.days.map((d) => ids(d.items))).toEqual([['a'], ['c'], [], ['b']]);
    expect(long.unplanned).toEqual([]);
    // Trip shortened to 2 days: day 4 is gone, its item is kept in Plansız.
    const short = groupPlan(items, '2027-01-05', '2027-01-06');
    expect(short.days).toHaveLength(2);
    expect(ids(short.unplanned)).toEqual(['b']);
    expect(ids([...short.days.flatMap((d) => d.items), ...short.unplanned]).sort()).toEqual([
      'a',
      'b',
      'c',
    ]);
    // Null day is Plansız too; a shifted trip keeps day numbers.
    const nul = groupPlan(
      [item('x', 0, null, 0), { ...item('y', 0), day: null }],
      '2027-03-01',
      '2027-03-02',
    );
    expect(ids(nul.unplanned)).toEqual(['x', 'y']);
  });
});

describe('ordering', () => {
  it('fills timed slots in time order and keeps untimed items in place', () => {
    const day = [
      item('note', 0),
      item('late', 1, '18:00'),
      item('free', 2),
      item('early', 3, '09:00'),
    ];
    expect(ids(orderDay(day))).toEqual(['note', 'early', 'free', 'late']);
  });

  it('ties on time keep manual order', () => {
    expect(ids(orderDay([item('b', 1, '10:00'), item('a', 0, '10:00')]))).toEqual(['a', 'b']);
  });

  it('moves one step and refuses no-op moves', () => {
    const day = [item('a', 0), item('b', 1), item('t1', 2, '09:00'), item('t2', 3, '12:00')];
    expect(ids(moveWithinDay(day, 'b', 'up') ?? [])).toEqual(['b', 'a', 't1', 't2']);
    expect(moveWithinDay(day, 'a', 'up')).toBeNull(); // first
    expect(moveWithinDay(day, 't2', 'down')).toBeNull(); // last
    // Swapping two timed items would be undone by the time rule.
    expect(moveWithinDay(day, 't1', 'down')).toBeNull();
    expect(moveOptions(day, 't1')).toEqual({ up: true, down: false });
    // An untimed item can pass a timed one.
    expect(ids(moveWithinDay(day, 'b', 'down') ?? [])).toEqual(['a', 't1', 'b', 't2']);
    expect(moveWithinDay(day, 'missing', 'up')).toBeNull();
  });
});

describe('caps', () => {
  it('40 per day, 300 per trip, moves exclude the moving item', () => {
    const full = Array.from({ length: PLAN_MAX_ITEMS_PER_DAY }, (_, i) => item(`d${i}`, i));
    expect(planCapError(full, 1, 3)).toBe('day_full');
    expect(planCapError(full, 2, 3)).toBeNull();
    expect(planCapError(full, 1, 3, 'd0')).toBeNull(); // moving within the same full day
    const trip = Array.from({ length: PLAN_MAX_ITEMS_PER_TRIP }, (_, i) =>
      item(`t${i}`, i, null, (i % 10) + 1),
    );
    expect(planCapError(trip, 1, 10)).toBe('trip_full');
    expect(planCapError(trip, 1, 10, 't5')).toBeNull(); // a move never adds
    // Plansız counts out-of-range days as well.
    const loose = Array.from({ length: PLAN_MAX_ITEMS_PER_DAY }, (_, i) =>
      item(`u${i}`, i, null, i % 2 ? 9 : 0),
    );
    expect(planCapError(loose, null, 3)).toBe('day_full');
  });
});

describe('parsePlanItem', () => {
  it('accepts a full item and normalises times / empties', () => {
    const r = parsePlanItem(
      {
        title: '  Narikala ',
        startTime: '9:05',
        endTime: '11:00',
        category: 'sight',
        place: ' ',
        note: 'Bilet kassada',
        day: '2',
      },
      4,
    );
    expect(r).toEqual({
      ok: true,
      data: {
        title: 'Narikala',
        startTime: '09:05',
        endTime: '11:00',
        category: 'sight',
        place: null,
        note: 'Bilet kassada',
        day: 2,
      },
    });
    const min = parsePlanItem({ title: 'X' }, 1);
    expect(min.ok && min.data).toMatchObject({ category: 'sight', day: null, startTime: null });
    expect(parsePlanItem({ title: 'X', day: 'none' }, 2)).toMatchObject({ ok: true });
  });

  it('returns one code per field', () => {
    const r = parsePlanItem(
      {
        title: ' ',
        startTime: '25:00',
        category: 'bar',
        place: 'p'.repeat(161),
        note: 'n'.repeat(501),
        day: 9,
      },
      4,
    );
    expect(r).toEqual({
      ok: false,
      errors: {
        title: 'required',
        startTime: 'time_invalid',
        category: 'category_invalid',
        place: 'too_long',
        note: 'too_long',
        day: 'day_invalid',
      },
    });
    expect(parsePlanItem({ title: 't'.repeat(81) }, 1)).toEqual({
      ok: false,
      errors: { title: 'too_long' },
    });
    expect(parsePlanItem({ title: 'a', startTime: '12:00', endTime: '11:00' }, 1)).toEqual({
      ok: false,
      errors: { endTime: 'end_before_start' },
    });
    expect(parsePlanItem({ title: 'a', endTime: '11:00' }, 1)).toEqual({
      ok: false,
      errors: { endTime: 'end_without_start' },
    });
    expect(parsePlanItem(null, 1)).toEqual({ ok: false, errors: { title: 'required' } });
  });

  it('move body', () => {
    expect(planMoveSchema(3).safeParse({ direction: 'up' }).success).toBe(true);
    expect(planMoveSchema(3).safeParse({ day: 3 }).success).toBe(true);
    expect(planMoveSchema(3).safeParse({ day: null }).success).toBe(true);
    expect(planMoveSchema(3).safeParse({ day: 4 }).success).toBe(false);
    expect(planMoveSchema(3).safeParse({ direction: 'left' }).success).toBe(false);
  });
});

describe('Google Maps links', () => {
  it('searches the place, else title + area', () => {
    expect(
      placeMapsUrl({ title: 'Narikala', place: 'Narikala Fortress, Tbilisi' }, 'Georgia'),
    ).toBe('https://www.google.com/maps/search/?api=1&query=Narikala%20Fortress%2C%20Tbilisi');
    expect(placeMapsUrl({ title: 'Fabrika & Co', place: null }, 'Georgia')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Fabrika%20%26%20Co%2C%20Georgia',
    );
    expect(placeMapsUrl({ title: 'X', place: null }, null)).toBe(
      'https://www.google.com/maps/search/?api=1&query=X',
    );
  });

  it('builds a day route with at most 10 stops', () => {
    expect(dayRouteUrl([{ title: 'A', place: null }], 'GE')).toBeNull();
    const two = dayRouteUrl(
      [
        { title: 'A', place: 'Old Town' },
        { title: 'B', place: null },
      ],
      'Georgia',
    );
    expect(two).toEqual({
      url: 'https://www.google.com/maps/dir/?api=1&origin=Old%20Town&destination=B%2C%20Georgia',
      stops: 2,
      truncated: false,
    });
    const many = dayRouteUrl(
      Array.from({ length: 13 }, (_, i) => ({ title: `P${i}`, place: `P${i}` })),
      null,
    );
    expect(many?.stops).toBe(PLAN_ROUTE_MAX_STOPS);
    expect(many?.truncated).toBe(true);
    const url = new URL(many?.url ?? '');
    expect(url.searchParams.get('origin')).toBe('P0');
    expect(url.searchParams.get('destination')).toBe('P9');
    expect(url.searchParams.get('waypoints')?.split('|')).toHaveLength(8);
  });
});
