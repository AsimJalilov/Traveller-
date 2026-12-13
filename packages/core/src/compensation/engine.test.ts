import { describe, expect, it } from 'vitest';
import { findAirport, greatCircleKm } from './airports';
import { carrierRegion, parseFlightNumber } from './carriers';
import { applicableRegimes, assessClaim, feeSplit, type ClaimFacts } from './engine';
import { createFlightStatusProvider, MockFlightStatusProvider } from './flight-status';

const f = (over: Partial<ClaimFacts>): ClaimFacts => ({
  from: 'FRA',
  to: 'GYD',
  carrier: 'LH',
  disruption: 'delay',
  arrivalDelayMinutes: 200,
  reason: 'technical',
  ...over,
});

describe('airports and carriers', () => {
  it('finds airports and measures great-circle distance', () => {
    const gyd = findAirport('gyd');
    const ist = findAirport('IST');
    if (!gyd || !ist) throw new Error('airports missing');
    expect(gyd.country).toBe('AZ');
    expect(ist.country).toBe('TR');
    const d = greatCircleKm(gyd, ist);
    expect(d).toBeGreaterThan(1700);
    expect(d).toBeLessThan(1800);
    expect(findAirport('ZZZ')).toBeNull();
  });

  it('parses flight numbers and carrier regions', () => {
    expect(parseFlightNumber('tk 342')).toEqual({ carrier: 'TK', number: '342' });
    expect(parseFlightNumber('J2-8')).toBeNull();
    expect(parseFlightNumber('12 34')).toBeNull();
    expect(carrierRegion('TK')).toBe('TR');
    expect(carrierRegion('LH')).toBe('EU');
    expect(carrierRegion('BA')).toBe('UK');
    expect(carrierRegion('J2')).toBe('other');
  });
});

describe('applicableRegimes', () => {
  it('covers EU departures on any carrier and EU arrivals only on EU carriers', () => {
    expect(applicableRegimes('DE', 'AZ', 'other')).toEqual(['EU261']);
    expect(applicableRegimes('AZ', 'DE', 'other')).toEqual([]);
    expect(applicableRegimes('AZ', 'DE', 'EU')).toEqual(['EU261']);
  });
  it('covers Türkiye departures and inbound Turkish carriers', () => {
    expect(applicableRegimes('TR', 'AZ', 'other')).toEqual(['TR_SHY']);
    expect(applicableRegimes('AZ', 'TR', 'TR')).toEqual(['TR_SHY']);
    expect(applicableRegimes('AZ', 'TR', 'other')).toEqual([]);
  });
  it('covers UK departures and does not double count EU→UK', () => {
    expect(applicableRegimes('GB', 'AZ', 'other')).toEqual(['UK261']);
    expect(applicableRegimes('FR', 'GB', 'EU')).toEqual(['EU261']);
  });
});

describe('assessClaim', () => {
  it('pays €400 for a 3h+ delay on a 1500–3500 km EU departure', () => {
    const a = assessClaim(f({}));
    expect(a).toMatchObject({ outcome: 'eligible', regime: 'EU261', amount: 400, currency: 'EUR' });
  });

  it('rejects delays under 3 hours and extraordinary circumstances', () => {
    expect(assessClaim(f({ arrivalDelayMinutes: 170 })).outcome).toBe('not_eligible');
    const w = assessClaim(f({ reason: 'weather' }));
    expect(w.outcome).toBe('not_eligible');
    expect(w.reasons).toEqual(['extraordinary']);
    // Airline staff strikes are not extraordinary (CJEU C-28/20).
    expect(assessClaim(f({ reason: 'airline_staff_strike' })).outcome).toBe('eligible');
  });

  it('halves long-haul compensation for 3–4 h delays', () => {
    const a = assessClaim(f({ from: 'FRA', to: 'JFK', carrier: 'LH', arrivalDelayMinutes: 200 }));
    expect(a).toMatchObject({ outcome: 'reduced', amount: 300 });
    expect(assessClaim(f({ from: 'FRA', to: 'JFK', arrivalDelayMinutes: 250 })).amount).toBe(600);
  });

  it('uses UK amounts in GBP', () => {
    expect(assessClaim(f({ from: 'LHR', to: 'IST', carrier: 'J2' }))).toMatchObject({
      regime: 'UK261',
      amount: 350,
      currency: 'GBP',
    });
  });

  it('applies Türkiye rules: no cash for delays, cash for late cancellations', () => {
    const delay = assessClaim(
      f({ from: 'IST', to: 'GYD', carrier: 'TK', arrivalDelayMinutes: 320 }),
    );
    expect(delay).toMatchObject({ outcome: 'not_eligible', regime: 'TR_SHY' });
    expect(delay.otherRights).toContain('refund');
    const cancel = assessClaim(
      f({ from: 'IST', to: 'GYD', carrier: 'TK', disruption: 'cancellation', noticeDays: 2 }),
    );
    expect(cancel).toMatchObject({ outcome: 'eligible', amount: 400 });
    const domestic = assessClaim(
      f({ from: 'IST', to: 'ESB', carrier: 'TK', disruption: 'cancellation', noticeDays: 1 }),
    );
    expect(domestic.amount).toBe(100);
  });

  it('handles cancellation notice and rerouting', () => {
    const c = (over: Partial<ClaimFacts>) =>
      assessClaim(f({ disruption: 'cancellation', ...over }));
    expect(c({ noticeDays: 20 }).outcome).toBe('not_eligible');
    expect(
      c({ noticeDays: 3, reroute: { departedEarlierMinutes: 30, arrivedLaterMinutes: 90 } })
        .outcome,
    ).toBe('not_eligible');
    expect(
      c({ noticeDays: 3, reroute: { departedEarlierMinutes: 30, arrivedLaterMinutes: 150 } }),
    ).toMatchObject({
      outcome: 'reduced',
      amount: 200,
    });
    expect(c({ noticeDays: 3, reroute: null }).amount).toBe(400);
  });

  it('handles denied boarding, out-of-scope and unknown airports', () => {
    expect(assessClaim(f({ disruption: 'denied_boarding' })).amount).toBe(400);
    expect(assessClaim(f({ disruption: 'denied_boarding', volunteered: true })).outcome).toBe(
      'not_eligible',
    );
    expect(assessClaim(f({ from: 'GYD', to: 'DXB', carrier: 'J2' })).outcome).toBe('not_covered');
    expect(assessClaim(f({ from: 'XXX' })).outcome).toBe('invalid');
  });

  it('splits the 25% success fee', () => {
    expect(feeSplit(40000)).toEqual({ fee: 10000, payout: 30000 });
    expect(feeSplit(40000, 0.2)).toEqual({ fee: 8000, payout: 32000 });
  });
});

describe('FlightStatusProvider', () => {
  it('mock returns stable results and rejects bad input', async () => {
    const p = new MockFlightStatusProvider();
    const a = await p.getStatus('TK 342', '2026-11-02');
    expect(a).toEqual(await p.getStatus('tk342', '2026-11-02'));
    expect(a?.flightNumber).toBe('TK342');
    expect(await p.getStatus('nope', '2026-11-02')).toBeNull();
    expect(createFlightStatusProvider({}).name).toBe('mock');
    expect(() => createFlightStatusProvider({ FLIGHT_STATUS_PROVIDER: 'api' })).toThrow(
      /FLIGHT_STATUS_API_KEY/,
    );
  });
});
