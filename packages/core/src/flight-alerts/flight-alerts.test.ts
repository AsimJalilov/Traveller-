import { describe, expect, it } from 'vitest';
import {
  AeroDataBoxFlightStatusProvider,
  MockFlightStatusProvider,
  adbTime,
  createFlightStatusProvider,
  type LiveFlightStatus,
} from '../compensation/flight-status';
import {
  arrivalDayShift,
  compensationOffer,
  compensationPath,
  displayFlightNumber,
  eventKey,
  flightDisplayState,
  flightEvents,
  localClock,
  matchBookingToTrip,
  nextFlightCheck,
  normalizeFlightNumber,
  parseFlightInput,
} from './flight-alerts';

const DATE = '2027-01-05';
// ZZ1–ZZ8 leave GYD at 10:00+04:00 = 06:00Z (ZZ3 VIE 10:00+01:00 = 09:00Z, ZZ4 IST 07:00Z).
const dep = (h: number, base = '2027-01-05T06:00:00Z') =>
  new Date(Date.parse(base) + h * 3_600_000);
const mockAt = (d: Date) => new MockFlightStatusProvider(() => d);
const live = async (n: string, at: Date) => {
  const s = await mockAt(at).getLiveStatus(n, DATE);
  if (!s) throw new Error('no status');
  return s;
};

describe('flight input', () => {
  it('normalises numbers and checks the trip window', () => {
    expect(normalizeFlightNumber('j2 8023')).toBe('J28023');
    expect(normalizeFlightNumber('nope')).toBeNull();
    expect(displayFlightNumber('TK342')).toBe('TK 342');
    const w = { min: '2027-01-04', max: '2027-01-11' };
    expect(parseFlightInput({ flightNumber: 'tk 342', date: '2027-01-04' }, w)).toEqual({
      ok: true,
      data: { flightNumber: 'TK342', date: '2027-01-04', delayThreshold: 15 },
    });
    const bad = parseFlightInput({ flightNumber: 'x', date: '2027-01-12', delayThreshold: 20 }, w);
    expect(bad).toEqual({
      ok: false,
      errors: {
        flightNumber: 'flight_invalid',
        date: 'date_invalid',
        delayThreshold: 'threshold_invalid',
      },
    });
    expect(parseFlightInput({ flightNumber: 'TK1', date: '2027-02-30' }, null).ok).toBe(false);
    expect(
      parseFlightInput({ flightNumber: 'TK1', date: '2027-02-03', delayThreshold: '60' }, null),
    ).toMatchObject({
      ok: true,
      data: { delayThreshold: 60 },
    });
  });
});

describe('mock scenarios', () => {
  it('ZZ2 is on time until T−3 h, then 45 min late, then lands +45', async () => {
    expect((await live('ZZ2', dep(-5))).departureDelayMinutes).toBe(0);
    const late = await live('ZZ2', dep(-2));
    expect(late.departureDelayMinutes).toBe(45);
    expect(late.departure.scheduled).toBe('2027-01-05T10:00+04:00');
    expect(localClock(late.departure.estimated)).toBe('10:45');
    expect(flightDisplayState(late, 15)).toBe('delayed');
    expect(flightDisplayState(late, 60)).toBe('scheduled');
    expect((await live('ZZ2', dep(4))).state).toBe('landed');
  });

  it('ZZ8 lands on the next local day', async () => {
    const s = await live('ZZ8', new Date('2027-01-04T00:00:00Z'));
    expect(s.departure.scheduled).toBe('2027-01-05T23:30+04:00');
    expect(arrivalDayShift(s.departure.scheduled, s.arrival.scheduled)).toBe(1);
  });

  it('other numbers are on time at 12:00 UTC without airports', async () => {
    const s = await live('TK342', dep(-10));
    expect(s.departure.airport).toBeNull();
    expect(s.state).toBe('scheduled');
    expect(await mockAt(dep(0)).getLiveStatus('bad', DATE)).toBeNull();
  });
});

describe('nextFlightCheck', () => {
  it('waits until two days before the date when nothing is known', () => {
    expect(
      nextFlightCheck(
        { date: DATE, status: null },
        new Date('2026-12-31T00:00:00Z'),
      )?.toISOString(),
    ).toBe('2027-01-03T00:00:00.000Z');
    expect(
      nextFlightCheck({ date: DATE, status: null }, new Date('2027-01-08T00:00:00Z')),
    ).toBeNull();
  });

  it('follows the cadence and stops at the end', async () => {
    const s = await live('ZZ1', dep(-30));
    const at = (h: number) => nextFlightCheck({ date: DATE, status: s }, dep(h))?.getTime();
    expect(at(-30)).toBe(dep(-24).getTime());
    expect(at(-20)).toBe(dep(-14).getTime());
    expect(at(-10)).toBe(dep(-6).getTime());
    expect(at(-7)).toBe(dep(-6).getTime());
    expect(at(-5)).toBe(dep(-4).getTime());
    expect(at(-2)).toBe(dep(-2 + 1 / 3).getTime());
    const flying = await live('ZZ1', dep(1));
    expect(flying.state).toBe('departed');
    expect(nextFlightCheck({ date: DATE, status: flying }, dep(1))?.getTime()).toBe(
      dep(1.75).getTime(),
    );
    expect(nextFlightCheck({ date: DATE, status: await live('ZZ1', dep(3)) }, dep(3))).toBeNull();
    expect(nextFlightCheck({ date: DATE, status: await live('ZZ4', dep(-2)) }, dep(-2))).toBeNull();
    // 12 h after the scheduled arrival with no landing: stop.
    expect(nextFlightCheck({ date: DATE, status: s }, dep(15))).toBeNull();
  });
});

describe('flightEvents', () => {
  it('delay once, again only after +30 min, then reduced', async () => {
    const on = await live('ZZ2', dep(-5));
    const late = await live('ZZ2', dep(-2));
    const a = flightEvents(on, late, 15, null);
    expect(a.events).toEqual([
      { kind: 'delay', minutes: 45, newTime: '2027-01-05T10:45+04:00', gate: 'A7' },
    ]);
    expect(a.notifiedDelay).toBe(45);
    expect(flightEvents(late, late, 15, 45).events).toEqual([]);
    const later: LiveFlightStatus = { ...late, departureDelayMinutes: 80 };
    expect(flightEvents(late, later, 15, 45).events[0]).toMatchObject({
      kind: 'delay',
      minutes: 80,
    });
    const back: LiveFlightStatus = { ...late, departureDelayMinutes: 5 };
    expect(flightEvents(late, back, 15, 45)).toMatchObject({
      events: [{ kind: 'delay_reduced', minutes: 5 }],
      notifiedDelay: null,
    });
    expect(flightEvents(on, late, 60, null).events).toEqual([]);
  });

  it('gate and terminal changes, first value silent', async () => {
    const none = await live('ZZ5', dep(-5));
    const a5 = await live('ZZ5', dep(-3));
    const b12 = await live('ZZ5', dep(-1));
    expect(flightEvents(none, a5, 15, null).events).toEqual([]);
    expect(flightEvents(null, a5, 15, null).events).toEqual([]);
    expect(flightEvents(a5, b12, 15, null).events).toEqual([
      { kind: 'gate', from: 'A5', to: 'B12' },
    ]);
    const t1 = await live('ZZ7', dep(-3));
    const t2 = await live('ZZ7', dep(-1));
    expect(flightEvents(t1, t2, 15, null).events).toEqual([
      { kind: 'terminal', from: '1', to: '2' },
    ]);
  });

  it('cancellation and diversion once', async () => {
    const before = await live('ZZ4', dep(-8, '2027-01-05T07:00:00Z'));
    const gone = await live('ZZ4', dep(-4, '2027-01-05T07:00:00Z'));
    expect(flightEvents(before, gone, 15, null).events).toEqual([{ kind: 'cancelled' }]);
    expect(flightEvents(gone, gone, 15, null).events).toEqual([]);
    const flying = await live('ZZ6', dep(1));
    const div = await live('ZZ6', dep(2.2));
    expect(flightEvents(flying, div, 15, null).events).toEqual([
      { kind: 'diverted', airport: 'SAW' },
    ]);
    expect(eventKey({ kind: 'gate', from: 'A', to: 'B12' })).toBe('gate:B12');
  });
});

describe('compensationOffer', () => {
  it('offers the check only when the rule engine may say yes', async () => {
    // ZZ3 VIE → GYD, 200 min late at arrival: EU261 departure from the EU.
    const zz3 = await live('ZZ3', dep(6, '2027-01-05T09:00:00Z'));
    expect(zz3.arrivalDelayMinutes).toBe(200);
    const q = compensationOffer(zz3);
    expect(q).toEqual({
      flight: 'ZZ3',
      date: DATE,
      from: 'VIE',
      to: 'GYD',
      type: 'delay',
      delay: 200,
    });
    expect(
      compensationPath('az', q ?? { flight: '', date: '', from: '', to: '', type: 'delay' }),
    ).toBe('/az/compensation?flight=ZZ3&date=2027-01-05&from=VIE&to=GYD&type=delay&delay=200');
    // ZZ4 IST → GYD cancelled: Turkish SHY covers departures from Türkiye.
    expect(compensationOffer(await live('ZZ4', dep(-1, '2027-01-05T07:00:00Z')))?.type).toBe(
      'cancellation',
    );
    // ZZ2 GYD → IST 45 min: no offer; unknown airports: no offer.
    expect(compensationOffer(await live('ZZ2', dep(4)))).toBeNull();
    expect(compensationOffer(await live('TK342', dep(0)))).toBeNull();
  });
});

describe('matchBookingToTrip', () => {
  const trips = [
    {
      id: 'a',
      startDate: '2027-01-05',
      endDate: '2027-01-10',
      originAirport: 'GYD',
      destinationCode: 'TR',
    },
    {
      id: 'b',
      startDate: '2027-03-01',
      endDate: '2027-03-05',
      originAirport: 'GYD',
      destinationCode: 'GE',
    },
  ];
  it('matches by date window and origin or destination country', () => {
    expect(
      matchBookingToTrip({ departDay: '2027-01-04', origin: 'GYD', destination: 'IST' }, trips)?.id,
    ).toBe('a');
    expect(
      matchBookingToTrip({ departDay: '2027-03-01', origin: 'NAJ', destination: 'TBS' }, trips)?.id,
    ).toBe('b');
    expect(
      matchBookingToTrip({ departDay: '2027-02-01', origin: 'GYD', destination: 'IST' }, trips),
    ).toBeNull();
  });
});

describe('AeroDataBox adapter (mocked HTTP)', () => {
  it('maps the documented response and sends only number + date', async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, headers: init.headers });
      return new Response(
        JSON.stringify([
          {
            number: 'J2 8023',
            status: 'Delayed',
            codeshareStatus: 'IsOperator',
            airline: { name: 'AZAL', iata: 'J2' },
            departure: {
              airport: { iata: 'GYD' },
              scheduledTime: { utc: '2027-01-05 06:00Z', local: '2027-01-05 10:00+04:00' },
              revisedTime: { utc: '2027-01-05 06:40Z', local: '2027-01-05 10:40+04:00' },
              terminal: '1',
              gate: 'B12',
            },
            arrival: {
              airport: { iata: 'IST' },
              scheduledTime: { utc: '2027-01-05 08:30Z', local: '2027-01-05 11:30+03:00' },
            },
            lastUpdatedUtc: '2027-01-05 05:55Z',
          },
        ]),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const p = new AeroDataBoxFlightStatusProvider(
      'key',
      undefined,
      fetchImpl,
      () => new Date('2027-01-05T06:00:00Z'),
    );
    const s = await p.getLiveStatus('j2 8023', DATE);
    expect(calls[0]?.url).toBe(
      'https://aerodatabox.p.rapidapi.com/flights/number/J28023/2027-01-05?withAircraftImage=false&withLocation=false&dateLocalRole=Departure',
    );
    expect(calls[0]?.headers['X-RapidAPI-Key']).toBe('key');
    expect(s).toMatchObject({
      state: 'scheduled',
      departureDelayMinutes: 40,
      departure: { gate: 'B12', terminal: '1', estimated: '2027-01-05T10:40+04:00' },
      airline: 'AZAL',
      legs: 1,
      updatedAt: '2027-01-05T05:55:00.000Z',
    });
    expect((await p.getStatus('J28023', DATE))?.state).toBe('scheduled');
  });

  it('handles 204, errors and the factory', async () => {
    const empty = new AeroDataBoxFlightStatusProvider(
      'k',
      'x.api.market/aedbx',
      (async () => new Response(null, { status: 204 })) as unknown as typeof fetch,
    );
    expect(await empty.getLiveStatus('TK1', DATE)).toBeNull();
    const fail = new AeroDataBoxFlightStatusProvider(
      'k',
      undefined,
      (async () => new Response('x', { status: 500 })) as unknown as typeof fetch,
    );
    await expect(fail.getLiveStatus('TK1', DATE)).rejects.toThrow(/500/);
    expect(adbTime('2027-01-05 10:00+0400')).toBe('2027-01-05T10:00+04:00');
    expect(adbTime('2027-01-05 10:00Z')).toBe('2027-01-05T10:00+00:00');
    expect(
      createFlightStatusProvider({
        FLIGHT_STATUS_PROVIDER: 'aerodatabox',
        FLIGHT_STATUS_API_KEY: 'k',
      }).name,
    ).toBe('aerodatabox');
    expect(() => createFlightStatusProvider({ FLIGHT_STATUS_PROVIDER: 'aerodatabox' })).toThrow(
      /FLIGHT_STATUS_API_KEY/,
    );
  });
});

describe('switches', () => {
  it('refuses the mock in production unless allowed', async () => {
    const { flightAlertsEnabled, flightStatusDailyCap, bookingChangePollHours } =
      await import('./flight-alerts');
    expect(flightAlertsEnabled({})).toBe(true);
    expect(flightAlertsEnabled({ FLIGHT_ALERTS_ENABLED: 'false' })).toBe(false);
    expect(flightAlertsEnabled({ NODE_ENV: 'production' })).toBe(false);
    expect(flightAlertsEnabled({ NODE_ENV: 'production', ALLOW_MOCK_FLIGHT_STATUS: '1' })).toBe(
      true,
    );
    expect(
      flightAlertsEnabled({ NODE_ENV: 'production', FLIGHT_STATUS_PROVIDER: 'aerodatabox' }),
    ).toBe(true);
    expect(flightStatusDailyCap({})).toBe(300);
    expect(flightStatusDailyCap({ FLIGHT_STATUS_DAILY_CAP: '0' })).toBe(0);
    expect(bookingChangePollHours({ BOOKING_CHANGE_POLL_HOURS: '100' })).toBe(6);
  });
});
