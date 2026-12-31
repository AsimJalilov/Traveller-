import { describe, expect, it } from 'vitest';
import {
  duePriceUpdate,
  dueTransitReminder,
  dueTripReminders,
  localDay,
  localHour,
  nextPriceUpdateDay,
  priceMove,
  reminderKey,
  type TripReminderState,
} from './reminders';

const trip = (over: Partial<TripReminderState> = {}): TripReminderState => ({
  startDate: '2027-03-20',
  createdDay: '2027-01-01',
  remindDeparture: true,
  remindChecklist: true,
  remindHotel: false,
  hotelBooked: false,
  ...over,
});
const open = { hasChecklist: true, missingRequired: 2 };
const none = new Set<string>();

describe('dueTripReminders', () => {
  it('sends departure 7 and 1 days before', () => {
    expect(dueTripReminders(trip(), '2027-03-13', open, none)).toContainEqual({
      kind: 'departure',
      step: '7',
      daysLeft: 7,
    });
    expect(
      dueTripReminders(trip(), '2027-03-19', open, none).filter((r) => r.kind === 'departure'),
    ).toEqual([{ kind: 'departure', step: '1', daysLeft: 1 }]);
    expect(
      dueTripReminders(trip(), '2027-03-12', open, none).filter((r) => r.kind === 'departure'),
    ).toEqual([]);
  });

  it('catches up a missed day inside the step window, but not the next step', () => {
    expect(
      dueTripReminders(trip(), '2027-03-15', open, none).map((r) => reminderKey(r.kind, r.step)),
    ).toEqual(['departure:7', 'checklist:14']);
    expect(
      dueTripReminders(trip(), '2027-03-15', open, new Set(['departure:7', 'checklist:14'])),
    ).toEqual([]);
  });

  it('checklist 14 and 3 days before only when required items are unticked', () => {
    expect(dueTripReminders(trip(), '2027-03-06', open, none)).toEqual([
      { kind: 'checklist', step: '14', daysLeft: 14 },
    ]);
    expect(dueTripReminders(trip(), '2027-03-17', open, none)).toContainEqual({
      kind: 'checklist',
      step: '3',
      daysLeft: 3,
    });
    expect(
      dueTripReminders(trip(), '2027-03-06', { hasChecklist: true, missingRequired: 0 }, none),
    ).toEqual([]);
    expect(
      dueTripReminders(trip(), '2027-03-06', { hasChecklist: false, missingRequired: 0 }, none),
    ).toEqual([]);
  });

  it('hotel 14 days before only when switched on and not booked', () => {
    expect(dueTripReminders(trip(), '2027-03-06', open, none).map((r) => r.kind)).toEqual([
      'checklist',
    ]);
    expect(
      dueTripReminders(trip({ remindHotel: true }), '2027-03-06', open, none).map((r) => r.kind),
    ).toEqual(['checklist', 'hotel']);
    expect(
      dueTripReminders(trip({ remindHotel: true, hotelBooked: true }), '2027-03-06', open, none),
    ).toHaveLength(1);
  });

  it('respects the switches and sends nothing on or after departure', () => {
    const off = trip({ remindDeparture: false, remindChecklist: false });
    expect(dueTripReminders(off, '2027-03-13', open, none)).toEqual([]);
    expect(dueTripReminders(trip(), '2027-03-20', open, none)).toEqual([]);
    expect(dueTripReminders(trip(), '2027-03-25', open, none)).toEqual([]);
  });

  it('skips steps whose day had passed when the trip was saved', () => {
    const late = trip({ createdDay: '2027-03-15' });
    expect(dueTripReminders(late, '2027-03-15', open, none)).toEqual([]);
    expect(dueTripReminders(late, '2027-03-17', open, none).map((r) => r.step)).toEqual(['3']);
  });
});

describe('price updates', () => {
  const s = {
    startDate: '2027-03-20',
    createdDay: '2027-03-01',
    remindPrice: true,
    flightBought: false,
    priceEveryDays: 3,
    lastSentDay: null,
  };

  it('first update N days after saving, then every N days after the last one', () => {
    expect(duePriceUpdate(s, '2027-03-03')).toBeNull();
    expect(duePriceUpdate(s, '2027-03-04')).toBe('2027-03-04');
    expect(duePriceUpdate({ ...s, lastSentDay: '2027-03-04' }, '2027-03-04')).toBeNull();
    expect(duePriceUpdate({ ...s, lastSentDay: '2027-03-04' }, '2027-03-06')).toBeNull();
    expect(duePriceUpdate({ ...s, lastSentDay: '2027-03-04' }, '2027-03-07')).toBe('2027-03-07');
    expect(nextPriceUpdateDay({ ...s, priceEveryDays: 4, lastSentDay: '2027-03-04' })).toBe(
      '2027-03-08',
    );
    // A late run moves the next period on from the day it was actually sent.
    expect(nextPriceUpdateDay({ ...s, lastSentDay: '2027-03-09' })).toBe('2027-03-12');
  });

  it('stops when the flight is bought, the switch is off or the trip has started', () => {
    expect(duePriceUpdate({ ...s, flightBought: true }, '2027-03-04')).toBeNull();
    expect(duePriceUpdate({ ...s, remindPrice: false }, '2027-03-04')).toBeNull();
    expect(duePriceUpdate({ ...s, lastSentDay: '2027-03-16' }, '2027-03-20')).toBeNull();
    expect(duePriceUpdate({ ...s, priceEveryDays: 9 }, '2027-03-04')).toBe('2027-03-04');
  });

  it('describes the move since the previous update', () => {
    expect(priceMove(null, 20000)).toEqual({ direction: 'first', diffCents: 0, percent: 0 });
    expect(priceMove(20000, 23000)).toEqual({ direction: 'up', diffCents: 3000, percent: 15 });
    expect(priceMove(20000, 18000)).toEqual({ direction: 'down', diffCents: -2000, percent: 10 });
    expect(priceMove(20000, 20000)).toEqual({ direction: 'same', diffCents: 0, percent: 0 });
    expect(priceMove(20000, 20010).percent).toBe(1);
  });
});

describe('reminder time zone (Asia/Baku, UTC+4)', () => {
  it('uses the Baku calendar day and hour', () => {
    expect(localDay(new Date('2027-03-12T19:59:00Z'))).toBe('2027-03-12');
    expect(localDay(new Date('2027-03-12T20:00:00Z'))).toBe('2027-03-13');
    expect(localHour(new Date('2027-03-13T04:59:00Z'))).toBe(8);
    expect(localHour(new Date('2027-03-13T05:00:00Z'))).toBe(9);
    expect(localHour(new Date('2027-03-12T20:00:00Z'))).toBe(0);
  });
});

describe('dueTransitReminder', () => {
  const trip = { startDate: '2027-03-30', createdDay: '2027-02-01', remindDeparture: true };
  it('is due once from 14 days before until the day before', () => {
    expect(dueTransitReminder(trip, '2027-03-15', new Set())).toBeNull();
    expect(dueTransitReminder(trip, '2027-03-16', new Set())).toEqual({ step: '14', daysLeft: 14 });
    expect(dueTransitReminder(trip, '2027-03-29', new Set())).toEqual({ step: '14', daysLeft: 1 });
    expect(dueTransitReminder(trip, '2027-03-30', new Set())).toBeNull();
    expect(
      dueTransitReminder(trip, '2027-03-20', new Set([reminderKey('transit', '14')])),
    ).toBeNull();
  });
  it('follows the departure switch and skips trips saved after the step', () => {
    expect(
      dueTransitReminder({ ...trip, remindDeparture: false }, '2027-03-20', new Set()),
    ).toBeNull();
    expect(
      dueTransitReminder({ ...trip, createdDay: '2027-03-18' }, '2027-03-20', new Set()),
    ).toBeNull();
  });
});
