import { describe, expect, it } from 'vitest';
import type { VisaType } from '../visa/types';
import {
  checkTransit,
  summarizeTransit,
  transitConnections,
  worseVerdict,
  TRANSIT_LAYOVER_BUCKETS,
  resultsNeedTransitAction,
} from './engine';
import { legsFromAirports, legsFromConnections, legsFromSlices } from './legs';
import type { PublicTransitRule, TransitContext, TransitLeg } from './types';

const COUNTRY: Record<string, string> = {
  TAS: 'UZ',
  GYD: 'AZ',
  FRA: 'DE',
  MUC: 'DE',
  AMS: 'NL',
  CDG: 'FR',
  JFK: 'US',
  IST: 'TR',
  SAW: 'TR',
  DOH: 'QA',
  DXB: 'AE',
  LHR: 'GB',
  LGW: 'GB',
  TBS: 'GE',
  KUL: 'MY',
  DEL: 'IN',
  ANC: 'US',
  NRT: 'JP',
};
const TZ: Record<string, string> = {
  LHR: 'Europe/London',
  LGW: 'Europe/London',
  DXB: 'Asia/Dubai',
  IST: 'Europe/Istanbul',
};
const SCHENGEN = new Set(['DE', 'NL', 'FR', 'AT', 'PL']);

function rule(p: Partial<PublicTransitRule>): PublicTransitRule {
  return {
    passportCountryCode: 'UZ',
    placeKind: 'area',
    areaCode: 'SCHENGEN',
    countryCode: null,
    airportCode: null,
    scenario: 'airside',
    type: 'airside_visa_required',
    maxHours: null,
    conditions: {},
    conditionsText: null,
    exemptVisas: [],
    exemptResidence: [],
    exemptionText: null,
    etaName: null,
    applyUrl: null,
    validFrom: null,
    validUntil: null,
    sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
    ...p,
  };
}

function ctx(
  rules: PublicTransitRule[] = [],
  visas: Record<string, VisaType> = {},
): TransitContext {
  return {
    rules,
    airportCountry: (c) => COUNTRY[c] ?? null,
    airportTimeZone: (c) => TZ[c] ?? null,
    schengen: SCHENGEN,
    visaType: (c) => visas[c] ?? null,
  };
}

const leg = (from: string, to: string, extra: Partial<TransitLeg> = {}): TransitLeg => ({
  from,
  to,
  ticket: 't',
  ...extra,
});
const DAY = '2027-03-01';

describe('transitConnections', () => {
  it('computes same-airport local layovers directly and marks airport changes', () => {
    const c = transitConnections(
      [
        [
          leg('GYD', 'IST', { arriveAt: '2027-03-01T10:00:00' }),
          leg('IST', 'AMS', { departAt: '2027-03-01T12:40:00' }),
        ],
        [
          leg('AMS', 'LHR', { arriveAt: '2027-03-08T10:00:00' }),
          leg('LGW', 'GYD', { departAt: '2027-03-08T15:00:00' }),
        ],
      ],
      (c) => TZ[c] ?? null,
    );
    expect(c[0]).toMatchObject({ airport: 'IST', layoverMinutes: 160, airportChange: false });
    expect(c[1]).toMatchObject({
      airport: 'LHR',
      nextAirport: 'LGW',
      airportChange: true,
      layoverMinutes: 300,
    });
  });

  it('leaves the layover null on an airport change with an unknown time zone', () => {
    const c = transitConnections([
      [
        leg('GYD', 'IST', { arriveAt: '2027-03-01T10:00:00' }),
        leg('SAW', 'AMS', { departAt: '2027-03-01T15:00:00' }),
      ],
    ]);
    expect(c[0]?.layoverMinutes).toBeNull();
  });
});

describe('checkTransit', () => {
  it('no published rule → unknown, never ok (TAS → FRA → JFK)', () => {
    const r = checkTransit(
      { passport: 'UZ', slices: [[leg('TAS', 'FRA'), leg('FRA', 'JFK')]], travelDate: DAY },
      ctx(),
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      airport: 'FRA',
      verdict: 'unknown',
      scenario: 'airside',
      area: 'SCHENGEN',
    });
    expect(summarizeTransit(r).verdict).toBe('unknown');
  });

  it('a published Schengen ATV rule decides FRA airside; held US visa exempts, GB does not', () => {
    const atv = rule({ exemptVisas: ['SCHENGEN', 'US', 'CA', 'JP'] });
    const base = {
      passport: 'UZ',
      slices: [[leg('TAS', 'FRA'), leg('FRA', 'JFK')]],
      travelDate: DAY,
    };
    expect(checkTransit({ ...base, heldVisas: [] }, ctx([atv]))[0]).toMatchObject({
      verdict: 'visa_required',
      rule: atv,
    });
    expect(checkTransit({ ...base, heldVisas: ['US'] }, ctx([atv]))[0]).toMatchObject({
      verdict: 'ok',
      exemptionApplied: 'US',
    });
    expect(checkTransit({ ...base, heldVisas: ['GB'] }, ctx([atv]))[0]?.verdict).toBe(
      'visa_required',
    );
    // Not answered + an exemption exists → conditional with the question.
    expect(checkTransit({ ...base, heldVisas: null }, ctx([atv]))[0]).toMatchObject({
      verdict: 'conditional',
      exemptionWouldHelp: ['SCHENGEN', 'US', 'CA', 'JP'],
    });
    // Owner, 31 Dec 2026: an unanswered question still needs the tick and the reminder.
    expect(resultsNeedTransitAction(checkTransit({ ...base, heldVisas: null }, ctx([atv])))).toBe(
      true,
    );
    expect(resultsNeedTransitAction(checkTransit({ ...base, heldVisas: ['US'] }, ctx([atv])))).toBe(
      false,
    );
  });

  it('derives ok from a visa-free visa rule only (AZ, GYD → IST → AMS)', () => {
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [
          [
            leg('GYD', 'IST', { arriveAt: '2027-03-01T08:00' }),
            leg('IST', 'AMS', { departAt: '2027-03-01T14:00' }),
          ],
        ],
        travelDate: DAY,
      },
      ctx([], { TR: 'visa_free', NL: 'visa_required' }),
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      airport: 'IST',
      verdict: 'ok',
      derivedFrom: 'visa_rule',
      layoverMinutes: 360,
    });
  });

  it('airside with a non-free visa rule is unknown; landside is visa_required / conditional / eta', () => {
    const slices = [[leg('GYD', 'DXB'), leg('DXB', 'KUL')]];
    expect(
      checkTransit({ passport: 'AZ', slices, travelDate: DAY }, ctx([], { AE: 'visa_required' }))[0]
        ?.verdict,
    ).toBe('unknown');
    const land = (v: VisaType) =>
      checkTransit(
        { passport: 'AZ', slices, travelDate: DAY, leavesAirport: true },
        ctx([], { AE: v }),
      )[0];
    expect(land('visa_required')).toMatchObject({
      verdict: 'visa_required',
      scenario: 'landside',
      reasons: ['leaves_airport'],
    });
    expect(land('evisa')?.verdict).toBe('conditional');
    expect(land('visa_on_arrival')?.verdict).toBe('conditional');
    expect(land('eta')?.verdict).toBe('eta_required');
  });

  it('airport change LHR → LGW is landside with the reason', () => {
    const landside = rule({
      placeKind: 'country',
      areaCode: null,
      countryCode: 'GB',
      scenario: 'landside',
      type: 'landside_visa_required',
    });
    const r = checkTransit(
      {
        passport: 'UZ',
        slices: [
          [
            leg('TAS', 'LHR', { arriveAt: '2027-03-01T10:00' }),
            leg('LGW', 'JFK', { departAt: '2027-03-01T16:00' }),
          ],
        ],
        travelDate: DAY,
        heldVisas: [],
      },
      ctx([landside]),
    );
    expect(r[0]).toMatchObject({
      airport: 'LHR',
      nextAirport: 'LGW',
      scenario: 'landside',
      verdict: 'visa_required',
    });
    expect(r[0]?.reasons).toContain('airport_change');
  });

  it('self-transfer (different tickets) is landside', () => {
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [[leg('GYD', 'DXB', { ticket: 'a' }), leg('DXB', 'KUL', { ticket: 'b' })]],
        travelDate: DAY,
      },
      ctx([], { AE: 'visa_required' }),
    );
    expect(r[0]).toMatchObject({
      scenario: 'landside',
      verdict: 'visa_required',
      reasons: ['separate_tickets'],
    });
  });

  it('a 14 h layover and a night layover (≥ 4 h over 00:00–05:00) are landside', () => {
    const long = checkTransit(
      {
        passport: 'AZ',
        slices: [
          [
            leg('GYD', 'IST', { arriveAt: '2027-03-01T06:00' }),
            leg('IST', 'KUL', { departAt: '2027-03-01T20:00' }),
          ],
        ],
        travelDate: DAY,
      },
      ctx([], { TR: 'visa_free' }),
    );
    expect(long[0]).toMatchObject({
      scenario: 'landside',
      reasons: ['long_layover'],
      verdict: 'ok',
    });
    const night = checkTransit(
      {
        passport: 'UZ',
        slices: [
          [
            leg('TAS', 'DXB', { arriveAt: '2027-03-01T23:30' }),
            leg('DXB', 'KUL', { departAt: '2027-03-02T04:00' }),
          ],
        ],
        travelDate: DAY,
      },
      ctx([], { AE: 'visa_required' }),
    );
    expect(night[0]).toMatchObject({
      scenario: 'landside',
      reasons: ['overnight'],
      verdict: 'visa_required',
    });
    // A 3 h night stop is not a night layover.
    const short = checkTransit(
      {
        passport: 'UZ',
        slices: [
          [
            leg('TAS', 'DXB', { arriveAt: '2027-03-01T23:30' }),
            leg('DXB', 'KUL', { departAt: '2027-03-02T02:30' }),
          ],
        ],
        travelDate: DAY,
      },
      ctx([], { AE: 'visa_required' }),
    );
    expect(short[0]?.scenario).toBe('airside');
  });

  it('night window uses the airport time zone for UTC instants', () => {
    // 19:30Z = 23:30 in Dubai; 00:00Z = 04:00 → night layover.
    const r = checkTransit(
      {
        passport: 'UZ',
        slices: [
          [
            leg('TAS', 'DXB', { arriveAt: '2027-03-01T19:30:00Z' }),
            leg('DXB', 'KUL', { departAt: '2027-03-02T00:00:00Z' }),
          ],
        ],
        travelDate: DAY,
      },
      ctx([], { AE: 'visa_required' }),
    );
    expect(r[0]?.reasons).toContain('overnight');
  });

  it('Schengen internal leg: FRA is the entry, verdict from the DE visa rule, MUC skipped', () => {
    const atv = rule({});
    const r = checkTransit(
      {
        passport: 'UZ',
        slices: [[leg('TAS', 'FRA'), leg('FRA', 'MUC'), leg('MUC', 'JFK')]],
        travelDate: DAY,
        heldVisas: [],
      },
      ctx([atv], { DE: 'visa_required' }),
    );
    expect(r[0]).toMatchObject({
      airport: 'FRA',
      verdict: 'visa_required',
      reasons: ['schengen_entry'],
      entryCountry: 'DE',
    });
    expect(r[0]?.rule).toBeUndefined();
    expect(r[1]).toMatchObject({ airport: 'MUC', skipped: 'schengen_internal' });
    expect(summarizeTransit(r)).toMatchObject({ verdict: 'visa_required', connections: 1 });
  });

  it('a Schengen destination makes the first Schengen connection the entry', () => {
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [[leg('GYD', 'FRA'), leg('FRA', 'AMS')]],
        travelDate: DAY,
        heldVisas: ['SCHENGEN'],
      },
      ctx([], { DE: 'visa_required' }),
    );
    expect(r[0]).toMatchObject({
      verdict: 'ok',
      exemptionApplied: 'SCHENGEN',
      reasons: ['schengen_entry'],
    });
  });

  it('skips the home country and the destination country', () => {
    const tr = checkTransit(
      { passport: 'TR', slices: [[leg('ESB', 'IST'), leg('IST', 'JFK')]], travelDate: DAY },
      { ...ctx(), airportCountry: (c) => (c === 'ESB' ? 'TR' : (COUNTRY[c] ?? null)) },
    );
    expect(tr[0]).toMatchObject({ skipped: 'home_country' });
    expect(summarizeTransit(tr)).toEqual({ verdict: null, connections: 0, airports: [] });
    const ge = checkTransit(
      { passport: 'GE', slices: [[leg('KUL', 'TBS'), leg('TBS', 'IST')]], travelDate: DAY },
      ctx(),
    );
    expect(ge[0]?.skipped).toBe('home_country');
    const dest = checkTransit(
      { passport: 'AZ', slices: [[leg('GYD', 'SAW'), leg('SAW', 'IST')]], travelDate: DAY },
      ctx(),
    );
    expect(dest[0]?.skipped).toBe('destination_entry');
  });

  it('US has no airside transit: visa required even for 2 h', () => {
    const us = rule({
      placeKind: 'country',
      areaCode: null,
      countryCode: 'US',
      scenario: 'both',
      type: 'landside_visa_required',
    });
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [
          [
            leg('GYD', 'JFK', { arriveAt: '2027-03-01T10:00' }),
            leg('JFK', 'NRT', { departAt: '2027-03-01T12:00' }),
          ],
        ],
        travelDate: DAY,
        heldVisas: [],
      },
      ctx([{ ...us, passportCountryCode: 'AZ' }]),
    );
    expect(r[0]).toMatchObject({
      verdict: 'visa_required',
      reasons: ['no_airside_transit'],
      scenario: 'airside',
    });
  });

  it('technical stop in a no-airside country adds a conditional line', () => {
    const us = rule({
      passportCountryCode: 'AZ',
      placeKind: 'country',
      areaCode: null,
      countryCode: 'US',
      scenario: 'both',
      type: 'landside_visa_required',
    });
    const r = checkTransit(
      { passport: 'AZ', slices: [[leg('GYD', 'NRT', { stops: ['ANC'] })]], travelDate: DAY },
      ctx([us]),
    );
    expect(r).toEqual([
      expect.objectContaining({
        airport: 'ANC',
        verdict: 'conditional',
        technicalStop: true,
        reasons: ['technical_stop'],
      }),
    ]);
  });

  it('two connections: two rows and the worst verdict', () => {
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [[leg('GYD', 'IST'), leg('IST', 'DOH'), leg('DOH', 'KUL')]],
        travelDate: DAY,
      },
      ctx(
        [
          rule({
            passportCountryCode: 'AZ',
            placeKind: 'country',
            areaCode: null,
            countryCode: 'QA',
            type: 'airside_visa_required',
          }),
        ],
        { TR: 'visa_free' },
      ),
    );
    expect(r.map((x) => x.verdict)).toEqual(['ok', 'visa_required']);
    expect(summarizeTransit(r)).toMatchObject({
      verdict: 'visa_required',
      connections: 2,
      airports: ['IST', 'DOH'],
    });
  });

  it('precedence airport > country > area, exact scenario before both', () => {
    const area = rule({});
    const country = rule({
      placeKind: 'country',
      areaCode: null,
      countryCode: 'DE',
      type: 'airside_ok',
    });
    const airport = rule({
      placeKind: 'airport',
      areaCode: null,
      countryCode: 'DE',
      airportCode: 'FRA',
      type: 'airside_visa_required',
    });
    const slices = [[leg('TAS', 'FRA'), leg('FRA', 'JFK')]];
    expect(
      checkTransit(
        { passport: 'UZ', slices, travelDate: DAY, heldVisas: [] },
        ctx([area, country]),
      )[0]?.verdict,
    ).toBe('ok');
    expect(
      checkTransit(
        { passport: 'UZ', slices, travelDate: DAY, heldVisas: [] },
        ctx([area, country, airport]),
      )[0]?.rule,
    ).toBe(airport);
  });

  it('validity dates: a future rule is used only from its validFrom', () => {
    const eta = rule({
      passportCountryCode: 'AZ',
      placeKind: 'country',
      areaCode: null,
      countryCode: 'GB',
      scenario: 'both',
      type: 'eta_required',
      etaName: 'UK ETA',
      validFrom: '2027-06-01',
    });
    const slices = [[leg('GYD', 'LHR'), leg('LHR', 'JFK')]];
    expect(
      checkTransit({ passport: 'AZ', slices, travelDate: '2027-05-31' }, ctx([eta]))[0]?.verdict,
    ).toBe('unknown');
    expect(
      checkTransit({ passport: 'AZ', slices, travelDate: '2027-06-01' }, ctx([eta]))[0]?.verdict,
    ).toBe('eta_required');
  });

  it('visa-free transit hours: ok within, visa_required beyond, conditional when unknown', () => {
    const vft = rule({
      passportCountryCode: 'AZ',
      placeKind: 'country',
      areaCode: null,
      countryCode: 'AE',
      scenario: 'landside',
      type: 'visa_free_transit_hours',
      maxHours: 24,
    });
    const run = (minutes: number | null) =>
      checkTransit(
        {
          passport: 'AZ',
          slices: [
            [leg('GYD', 'DXB', { layover: { minutes }, leavesAfter: true }), leg('DXB', 'KUL')],
          ],
          travelDate: DAY,
        },
        ctx([vft]),
      )[0];
    expect(run(TRANSIT_LAYOVER_BUCKETS['12to24'].minutes)?.verdict).toBe('ok');
    expect(run(TRANSIT_LAYOVER_BUCKETS.gt24.minutes)).toMatchObject({
      verdict: 'visa_required',
      reasons: expect.arrayContaining(['max_hours_exceeded']),
    });
    expect(run(null)?.verdict).toBe('conditional');
  });

  it('sameTerminalOnly: terminal change → conditional', () => {
    const ok = rule({
      passportCountryCode: 'AZ',
      placeKind: 'country',
      areaCode: null,
      countryCode: 'GB',
      type: 'airside_ok',
      conditions: { sameTerminalOnly: true },
    });
    const r = checkTransit(
      {
        passport: 'AZ',
        slices: [
          [leg('GYD', 'LHR', { toTerminal: '4' }), leg('LHR', 'JFK', { fromTerminal: '5' })],
        ],
        travelDate: DAY,
      },
      ctx([ok]),
    );
    expect(r[0]).toMatchObject({ verdict: 'conditional', reasons: ['terminal_change'] });
  });

  it('unknown ticketing (trip picks) → airside verdict with a landside alternate', () => {
    const r = checkTransit(
      { passport: 'AZ', slices: legsFromAirports(['GYD', 'DXB', 'KUL']), travelDate: DAY },
      ctx([], { AE: 'visa_required' }),
    );
    expect(r[0]).toMatchObject({
      scenario: 'airside',
      verdict: 'unknown',
      reasons: ['ticket_unknown'],
      alternate: { scenario: 'landside', verdict: 'visa_required' },
    });
  });

  it('an airport missing from the table is unknown', () => {
    const r = checkTransit(
      { passport: 'AZ', slices: [[leg('GYD', 'QQQ'), leg('QQQ', 'KUL')]], travelDate: DAY },
      ctx(),
    );
    expect(r[0]).toMatchObject({ airport: 'QQQ', verdict: 'unknown', country: null });
  });

  it('checks the return slice separately', () => {
    const slices = legsFromSlices(
      [
        {
          segments: [
            { from: 'GYD', to: 'IST' },
            { from: 'IST', to: 'KUL' },
          ],
        },
        {
          segments: [
            { from: 'KUL', to: 'DOH' },
            { from: 'DOH', to: 'GYD' },
          ],
        },
      ],
      'offer',
    );
    const r = checkTransit(
      { passport: 'AZ', slices, travelDate: DAY },
      ctx([], { TR: 'visa_free' }),
    );
    expect(r.map((x) => [x.slice, x.airport, x.verdict])).toEqual([
      [0, 'IST', 'ok'],
      [1, 'DOH', 'unknown'],
    ]);
  });

  it('search quote legs share one ticket', () => {
    expect(legsFromConnections('GYD', ['IST'], 'KUL')).toEqual([
      [
        { from: 'GYD', to: 'IST', ticket: 'quote' },
        { from: 'IST', to: 'KUL', ticket: 'quote' },
      ],
    ]);
  });

  it('worseVerdict orders visa > eta > conditional > unknown > ok', () => {
    expect(worseVerdict('ok', 'unknown')).toBe('unknown');
    expect(worseVerdict('conditional', 'eta_required')).toBe('eta_required');
    expect(worseVerdict('visa_required', 'eta_required')).toBe('visa_required');
  });
});
