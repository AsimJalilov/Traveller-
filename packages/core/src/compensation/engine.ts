import { findAirport, greatCircleKm } from './airports';
import { carrierRegion, type CarrierRegion } from './carriers';

/**
 * Passenger-rights eligibility engine. Deterministic rules only: AI never decides eligibility.
 * Amounts and scope follow the regulations below; every result carries the source and the
 * rules are marked for legal review before production use.
 */
export type Regime = 'EU261' | 'UK261' | 'TR_SHY';
export type Disruption = 'delay' | 'cancellation' | 'denied_boarding';
export type Reason =
  | 'technical'
  | 'airline_staff_strike'
  | 'weather'
  | 'air_traffic_control'
  | 'security'
  | 'other_extraordinary'
  | 'unknown';

export const EXTRAORDINARY: readonly Reason[] = [
  'weather',
  'air_traffic_control',
  'security',
  'other_extraordinary',
];

export const REGIME_SOURCES: Record<Regime, string> = {
  EU261: 'https://eur-lex.europa.eu/eli/reg/2004/261/oj',
  UK261: 'https://www.legislation.gov.uk/uksi/2019/278/contents',
  TR_SHY: 'https://www.mevzuat.gov.tr/',
};

/** EU + EEA + Switzerland: the territorial scope of EU261. */
export const EU261_COUNTRIES = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS NO LI CH'.split(
    ' ',
  ),
);

export interface ClaimFacts {
  from: string; // IATA
  to: string; // IATA (final destination of the booking)
  carrier: string; // operating carrier IATA code
  disruption: Disruption;
  /** Delay at the final destination in minutes (delay), ignored otherwise. */
  arrivalDelayMinutes?: number;
  /** Cancellation: days between the airline's notice and the scheduled departure. */
  noticeDays?: number;
  /** Cancellation: alternative flight offered by the airline, if taken. */
  reroute?: { departedEarlierMinutes: number; arrivedLaterMinutes: number } | null;
  reason: Reason;
  /** Passenger gave up the seat voluntarily (denied boarding). */
  volunteered?: boolean;
}

export type Outcome = 'eligible' | 'reduced' | 'not_eligible' | 'not_covered' | 'invalid';

export interface Assessment {
  outcome: Outcome;
  regime: Regime | null;
  distanceKm: number | null;
  /** Compensation per passenger; 0 when not eligible. */
  amount: number;
  currency: 'EUR' | 'GBP';
  /** i18n keys under compensation.reasons explaining the decision. */
  reasons: string[];
  /** Other rights that still apply (care, refund) as i18n keys. */
  otherRights: string[];
  sourceUrl: string | null;
  carrierRegion: CarrierRegion;
}

export function applicableRegimes(
  fromCountry: string,
  toCountry: string,
  region: CarrierRegion,
): Regime[] {
  const out: Regime[] = [];
  const fromEu = EU261_COUNTRIES.has(fromCountry);
  const toEu = EU261_COUNTRIES.has(toCountry);
  if (fromEu || (toEu && region === 'EU')) out.push('EU261');
  if (fromCountry === 'GB' || (toCountry === 'GB' && (region === 'UK' || region === 'EU'))) {
    // An EU departure to the UK on an EU carrier is already covered by EU261.
    if (!(fromEu && toCountry === 'GB')) out.push('UK261');
  }
  if (fromCountry === 'TR' || (toCountry === 'TR' && region === 'TR')) out.push('TR_SHY');
  return out;
}

function band(distanceKm: number, regime: Regime, intraEu: boolean, domestic: boolean): number {
  if (regime === 'TR_SHY') {
    if (domestic) return 100;
    return distanceKm <= 1500 ? 250 : distanceKm <= 3500 ? 400 : 600;
  }
  if (regime === 'UK261') return distanceKm <= 1500 ? 220 : distanceKm <= 3500 ? 350 : 520;
  if (distanceKm <= 1500) return 250;
  if (intraEu || distanceKm <= 3500) return 400;
  return 600;
}

const fail = (
  outcome: Outcome,
  reasons: string[],
  extra: Partial<Assessment> = {},
): Assessment => ({
  outcome,
  regime: null,
  distanceKm: null,
  amount: 0,
  currency: 'EUR',
  reasons,
  otherRights: [],
  sourceUrl: null,
  carrierRegion: 'other',
  ...extra,
});

export function assessClaim(f: ClaimFacts): Assessment {
  const from = findAirport(f.from);
  const to = findAirport(f.to);
  if (!from || !to || from.iata === to.iata) return fail('invalid', ['unknownAirport']);
  const region = carrierRegion(f.carrier);
  const distanceKm = greatCircleKm(from, to);
  const regimes = applicableRegimes(from.country, to.country, region);
  const base = { distanceKm, carrierRegion: region };
  if (regimes.length === 0) return fail('not_covered', ['outOfScope'], base);

  const regime = regimes[0] as Regime;
  const currency = regime === 'UK261' ? 'GBP' : 'EUR';
  const sourceUrl = REGIME_SOURCES[regime];
  const intraEu = EU261_COUNTRIES.has(from.country) && EU261_COUNTRIES.has(to.country);
  const domestic = from.country === to.country;
  const full = band(distanceKm, regime, intraEu, domestic);
  const ctx = { ...base, regime, currency, sourceUrl } as const;
  const careRights = ['care', 'refundOrReroute'];

  if (EXTRAORDINARY.includes(f.reason)) {
    return { ...fail('not_eligible', ['extraordinary'], ctx), otherRights: careRights };
  }

  switch (f.disruption) {
    case 'delay': {
      const delay = f.arrivalDelayMinutes ?? 0;
      if (regime === 'TR_SHY') {
        // SHY-YOLCU gives care and (from 5 h) a refund for delays, but no cash compensation.
        return {
          ...fail('not_eligible', ['trDelayNoCash'], ctx),
          otherRights: delay >= 300 ? ['care', 'refund'] : ['care'],
        };
      }
      if (delay < 180)
        return { ...fail('not_eligible', ['delayUnder3h'], ctx), otherRights: ['care'] };
      // Long-haul (>3500 km, not intra-EU) delayed 3–4 h: 50% (Art. 7(2)(c), Sturgeon).
      const reduced = full === (regime === 'UK261' ? 520 : 600) && delay < 240;
      return {
        outcome: reduced ? 'reduced' : 'eligible',
        ...ctx,
        amount: reduced ? full / 2 : full,
        reasons: [reduced ? 'delayLongHaulReduced' : 'delayOver3h'],
        otherRights: ['care'],
      };
    }
    case 'cancellation': {
      const notice = f.noticeDays ?? 0;
      if (notice >= 14)
        return { ...fail('not_eligible', ['noticeOver14'], ctx), otherRights: careRights };
      const r = f.reroute;
      if (r && regime !== 'TR_SHY') {
        const ok =
          notice >= 7
            ? r.departedEarlierMinutes <= 120 && r.arrivedLaterMinutes < 240
            : r.departedEarlierMinutes <= 60 && r.arrivedLaterMinutes < 120;
        if (ok)
          return { ...fail('not_eligible', ['rerouteCloseEnough'], ctx), otherRights: careRights };
        // Rerouted with a small arrival delay: compensation may be halved (Art. 7(2)).
        const limit = distanceKm <= 1500 ? 120 : distanceKm <= 3500 || intraEu ? 180 : 240;
        if (r.arrivedLaterMinutes <= limit) {
          return {
            outcome: 'reduced',
            ...ctx,
            amount: full / 2,
            reasons: ['rerouteReduced'],
            otherRights: careRights,
          };
        }
      }
      return {
        outcome: 'eligible',
        ...ctx,
        amount: full,
        reasons: ['cancelledLate'],
        otherRights: careRights,
      };
    }
    case 'denied_boarding': {
      if (f.volunteered)
        return { ...fail('not_eligible', ['volunteered'], ctx), otherRights: ['agreedBenefits'] };
      return {
        outcome: 'eligible',
        ...ctx,
        amount: full,
        reasons: ['deniedBoarding'],
        otherRights: careRights,
      };
    }
  }
}

/** Platform success fee on compensation actually received. */
/** Fee for new claims. Each claim stores the percent it was signed with (Claim.feePercent). */
export const SUCCESS_FEE_PERCENT = 25;
export const SUCCESS_FEE_RATE = SUCCESS_FEE_PERCENT / 100;

export function feeSplit(receivedMinor: number, rate = SUCCESS_FEE_RATE) {
  const fee = Math.round(receivedMinor * rate);
  return { fee, payout: receivedMinor - fee };
}
