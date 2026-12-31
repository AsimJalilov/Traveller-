import type { LocalizedText } from '../checklist/checklist';
import type { ThirdCountryVisa } from '../visa/alt-entry';
import type { VisaType } from '../visa/types';

/**
 * Tranzit viza yoxlaması. Pure, client-safe types: no Node imports. A rule reaches users only
 * after an admin verified and published it (`isPublishedTransitRule`); seeded rows are drafts.
 */

export const TRANSIT_PLACE_KINDS = ['area', 'country', 'airport'] as const;
export type TransitPlaceKind = (typeof TRANSIT_PLACE_KINDS)[number];

export const TRANSIT_SCENARIOS = ['airside', 'landside', 'both'] as const;
export type TransitRuleScenario = (typeof TRANSIT_SCENARIOS)[number];
export type TransitScenario = 'airside' | 'landside';

export const TRANSIT_RULE_TYPES = [
  'airside_ok',
  'airside_visa_required',
  'landside_visa_required',
  'visa_free_transit_hours',
  'eta_required',
] as const;
export type TransitRuleType = (typeof TRANSIT_RULE_TYPES)[number];

/** Worst first: the badge of several connections shows the first one present. */
export const TRANSIT_VERDICTS = [
  'visa_required',
  'eta_required',
  'conditional',
  'unknown',
  'ok',
] as const;
export type TransitVerdict = (typeof TRANSIT_VERDICTS)[number];

export const TRANSIT_REASONS = [
  'airport_change',
  'separate_tickets',
  'ticket_unknown',
  'long_layover',
  'overnight',
  'leaves_airport',
  'no_airside_transit',
  'schengen_entry',
  'terminal_change',
  'max_hours_exceeded',
  'technical_stop',
] as const;
export type TransitReason = (typeof TRANSIT_REASONS)[number];

/** Area codes (CountryGroup.code) a rule may target. */
export const TRANSIT_AREAS = ['SCHENGEN'] as const;
export type TransitArea = (typeof TRANSIT_AREAS)[number];

/** Residence-permit codes: the visa codes plus the EEA (EU / EEA / CH residence). */
export const TRANSIT_RESIDENCE_CODES = [
  'EEA',
  'SCHENGEN',
  'US',
  'GB',
  'CA',
  'IE',
  'AU',
  'JP',
  'NZ',
  'KR',
  'SG',
] as const;
export type TransitResidenceCode = (typeof TRANSIT_RESIDENCE_CODES)[number];

export interface TransitConditions {
  sameTerminalOnly?: boolean;
  onwardTicketRequired?: boolean;
  sameDayOnly?: boolean;
  noAirportChange?: boolean;
}
export const TRANSIT_CONDITION_FLAGS = [
  'sameTerminalOnly',
  'onwardTicketRequired',
  'sameDayOnly',
  'noAirportChange',
] as const;

/** What users (and the engine) see of a published rule: no verification data, no admin note. */
export interface PublicTransitRule {
  passportCountryCode: string;
  placeKind: TransitPlaceKind;
  areaCode: string | null;
  countryCode: string | null;
  airportCode: string | null;
  scenario: TransitRuleScenario;
  type: TransitRuleType;
  maxHours: number | null;
  conditions: TransitConditions;
  conditionsText: LocalizedText | null;
  exemptVisas: string[];
  exemptResidence: string[];
  exemptionText: LocalizedText | null;
  etaName: string | null;
  applyUrl: string | null;
  /** YYYY-MM-DD */
  validFrom: string | null;
  validUntil: string | null;
  sourceUrl: string;
}

/** One flight. `ticket` groups legs bought together; different keys = separate tickets. */
export interface TransitLeg {
  from: string;
  to: string;
  /** Local wall-clock time at the airport (Duffel) or an ISO instant with Z / offset. */
  departAt?: string;
  arriveAt?: string;
  fromTerminal?: string;
  toTerminal?: string;
  /** undefined = ticketing unknown (picked airports, manual tracked flights). */
  ticket?: string;
  /** Technical stops (airport codes) on this leg: not connections. */
  stops?: string[];
  /** Checker input: the layover after this leg when there are no times. */
  layover?: { minutes: number | null; overnight?: boolean };
  /** Checker input: the traveller leaves the airport after this leg. */
  leavesAfter?: boolean;
}

export interface TransitCheckInput {
  passport: string;
  slices: TransitLeg[][];
  /** null = not asked (an exemption then makes the verdict "conditional"). */
  heldVisas?: readonly string[] | null;
  heldResidence?: readonly string[] | null;
  /** The traveller leaves the airport at every connection. */
  leavesAirport?: boolean;
  /** YYYY-MM-DD: the rule must be valid on this day. */
  travelDate: string;
}

/** Lookups the engine needs (the caller loads them; the engine stays pure). */
export interface TransitContext {
  /** Published rules of the passport (others are ignored). */
  rules: readonly PublicTransitRule[];
  airportCountry: (iata: string) => string | null;
  airportTimeZone?: (iata: string) => string | null;
  /** Schengen member country codes (from CountryGroup data, never hard-coded). */
  schengen: ReadonlySet<string>;
  /** The passport's visa rule type for a country (published VisaRule), or null. */
  visaType: (country: string) => VisaType | null;
}

export interface TransitConnectionResult {
  airport: string;
  /** Departure airport when the connection changes airports (LHR → LGW). */
  nextAirport?: string;
  country: string | null;
  area?: TransitArea;
  /** Index of the slice (0 = outbound). */
  slice: number;
  layoverMinutes: number | null;
  scenario: TransitScenario;
  reasons: TransitReason[];
  verdict: TransitVerdict;
  rule?: PublicTransitRule;
  derivedFrom?: 'visa_rule';
  /** The visa type a derived verdict comes from. */
  derivedVisa?: VisaType;
  /** Schengen entry: the member state whose visa rule decides. */
  entryCountry?: string;
  exemptionApplied?: string;
  exemptionWouldHelp?: string[];
  alternate?: {
    scenario: 'landside';
    verdict: TransitVerdict;
    reasons: TransitReason[];
    rule?: PublicTransitRule;
    derivedFrom?: 'visa_rule';
  };
  skipped?: 'home_country' | 'destination_entry' | 'schengen_internal';
  /** Technical stop line (no plane change). */
  technicalStop?: boolean;
}

export interface TransitSummary {
  /** null when nothing needs checking (no connections, or only skipped ones). */
  verdict: TransitVerdict | null;
  connections: number;
  /** Airports of the counted connections, in order. */
  airports: string[];
}

export type HeldVisas = {
  visas: ThirdCountryVisa[];
  residence: TransitResidenceCode[];
  none: boolean;
};
