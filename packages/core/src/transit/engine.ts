import type { VisaType } from '../visa/types';
import {
  TRANSIT_VERDICTS,
  type PublicTransitRule,
  type TransitCheckInput,
  type TransitConnectionResult,
  type TransitContext,
  type TransitLeg,
  type TransitReason,
  type TransitScenario,
  type TransitSummary,
  type TransitVerdict,
} from './types';

/** A layover this long or longer means leaving the airport (owner answer 4). */
export const TRANSIT_LANDSIDE_HOURS = 12;
/** Night layover: overlaps local 00:00–05:00 and lasts at least 4 hours. */
export const TRANSIT_NIGHT_START_HOUR = 0;
export const TRANSIT_NIGHT_END_HOUR = 5;
export const TRANSIT_NIGHT_MIN_HOURS = 4;
/** Layover buckets of the checker (minutes used by the engine). */
export const TRANSIT_LAYOVER_BUCKETS = {
  lt6: { minutes: 180 },
  '6to12': { minutes: 540 },
  '12to24': { minutes: 1080 },
  gt24: { minutes: 1800 },
  night: { minutes: 480, overnight: true },
  unknown: { minutes: null },
} as const;
export type TransitLayoverBucket = keyof typeof TRANSIT_LAYOVER_BUCKETS;

const RANK: Record<TransitVerdict, number> = Object.fromEntries(
  TRANSIT_VERDICTS.map((v, i) => [v, TRANSIT_VERDICTS.length - i]),
) as Record<TransitVerdict, number>;

/** The worse of two verdicts (visa_required > eta_required > conditional > unknown > ok). */
export function worseVerdict(a: TransitVerdict, b: TransitVerdict): TransitVerdict {
  return RANK[a] >= RANK[b] ? a : b;
}

const OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/i;
const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/** Minutes since the epoch of the wall clock (no zone): "local times subtracted directly". */
function wallMinutes(s: string): number | null {
  const m = WALL_RE.exec(s);
  if (!m) return null;
  const t = Date.UTC(+(m[1] ?? 0), +(m[2] ?? 1) - 1, +(m[3] ?? 1), +(m[4] ?? 0), +(m[5] ?? 0));
  return Number.isFinite(t) ? t / 60_000 : null;
}

/** Offset (minutes east of UTC) of a time zone at an instant; null when the zone is unknown. */
function zoneOffset(tz: string, instantMs: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(instantMs));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? NaN);
    const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return Number.isFinite(local) ? Math.round((local - instantMs) / 60_000) : null;
  } catch {
    return null;
  }
}

/** Absolute minutes (UTC) of a time at an airport, or null. */
function absMinutes(s: string, tz: string | null): number | null {
  if (OFFSET_RE.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? t / 60_000 : null;
  }
  const wall = wallMinutes(s);
  if (wall === null || !tz) return null;
  const off = zoneOffset(tz, wall * 60_000);
  return off === null ? null : wall - off;
}

/** Local wall-clock minutes of a time at an airport (for the night window). */
function localMinutes(s: string, tz: string | null): number | null {
  if (!OFFSET_RE.test(s)) return wallMinutes(s);
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  if (!tz) return wallMinutes(new Date(t).toISOString());
  const off = zoneOffset(tz, t);
  return off === null ? null : t / 60_000 + off;
}

/** Whether [start, end] (local minutes) overlaps 00:00–05:00 on any day. */
function overlapsNight(start: number, end: number): boolean {
  const DAY = 1440;
  const from = TRANSIT_NIGHT_START_HOUR * 60;
  const to = TRANSIT_NIGHT_END_HOUR * 60;
  for (let d = Math.floor(start / DAY) * DAY; d <= end; d += DAY) {
    if (start < d + to && end > d + from) return true;
  }
  return false;
}

export interface TransitConnection {
  slice: number;
  index: number;
  airport: string;
  nextAirport: string;
  inLeg: TransitLeg;
  outLeg: TransitLeg;
  layoverMinutes: number | null;
  overnight: boolean;
  airportChange: boolean;
}

/** Connections of every slice: the points between consecutive legs. */
export function transitConnections(
  slices: readonly (readonly TransitLeg[])[],
  tz: (iata: string) => string | null = () => null,
): TransitConnection[] {
  const out: TransitConnection[] = [];
  slices.forEach((legs, s) => {
    for (let i = 0; i + 1 < legs.length; i++) {
      const a = legs[i];
      const b = legs[i + 1];
      if (!a || !b) continue;
      const airportChange = a.to !== b.from;
      let minutes: number | null = null;
      let overnight = false;
      if (a.arriveAt && b.departAt) {
        if (!airportChange && !OFFSET_RE.test(a.arriveAt) && !OFFSET_RE.test(b.departAt)) {
          const x = wallMinutes(a.arriveAt);
          const y = wallMinutes(b.departAt);
          minutes = x !== null && y !== null ? y - x : null;
        } else {
          const x = absMinutes(a.arriveAt, tz(a.to));
          const y = absMinutes(b.departAt, tz(b.from));
          minutes = x !== null && y !== null ? Math.round(y - x) : null;
        }
        if (minutes !== null && minutes < 0) minutes = null;
        const ls = localMinutes(a.arriveAt, tz(a.to));
        if (minutes !== null && ls !== null)
          overnight = minutes >= TRANSIT_NIGHT_MIN_HOURS * 60 && overlapsNight(ls, ls + minutes);
      } else if (a.layover) {
        minutes = a.layover.minutes;
        overnight = !!a.layover.overnight;
      }
      out.push({
        slice: s,
        index: i,
        airport: a.to,
        nextAirport: b.from,
        inLeg: a,
        outLeg: b,
        layoverMinutes: minutes,
        overnight,
        airportChange,
      });
    }
  });
  return out;
}

const validOn = (r: PublicTransitRule, day: string) =>
  (!r.validFrom || r.validFrom <= day) && (!r.validUntil || r.validUntil >= day);

/**
 * The rule for a connection: published rules of the passport valid on the day. Precedence
 * airport > country > area (Schengen when the country is a member); per place the exact
 * scenario first, then `both`.
 */
export function matchTransitRule(
  rules: readonly PublicTransitRule[],
  passport: string,
  place: { airport: string; country: string | null; schengen: boolean },
  scenario: TransitScenario,
  day: string,
): PublicTransitRule | undefined {
  const mine = rules.filter((r) => r.passportCountryCode === passport && validOn(r, day));
  const places: ((r: PublicTransitRule) => boolean)[] = [
    (r) => r.placeKind === 'airport' && r.airportCode === place.airport,
    (r) => r.placeKind === 'country' && !!place.country && r.countryCode === place.country,
    (r) => r.placeKind === 'area' && place.schengen && r.areaCode === 'SCHENGEN',
  ];
  for (const at of places) {
    const here = mine.filter(at);
    const hit =
      here.find((r) => r.scenario === scenario) ?? here.find((r) => r.scenario === 'both');
    if (hit) return hit;
  }
  return undefined;
}

/** Only published rules reach the engine; an airside-only rule never decides a landside case. */
function ruleFits(r: PublicTransitRule, scenario: TransitScenario) {
  if (r.type === 'airside_ok' || r.type === 'airside_visa_required') return scenario === 'airside';
  return true;
}

interface Verdict {
  verdict: TransitVerdict;
  reasons: TransitReason[];
  rule?: PublicTransitRule;
  derivedFrom?: 'visa_rule';
  derivedVisa?: VisaType;
  exemptionApplied?: string;
  exemptionWouldHelp?: string[];
}

/** Verdict when no transit rule matches: only a visa-free visa rule can give "ok". */
export function deriveFromVisaRule(visa: VisaType | null, scenario: TransitScenario): Verdict {
  if (!visa) return { verdict: 'unknown', reasons: [] };
  if (visa === 'visa_free')
    return { verdict: 'ok', reasons: [], derivedFrom: 'visa_rule', derivedVisa: visa };
  if (scenario === 'airside') return { verdict: 'unknown', reasons: [] };
  const verdict: TransitVerdict =
    visa === 'eta' ? 'eta_required' : visa === 'visa_required' ? 'visa_required' : 'conditional';
  return { verdict, reasons: [], derivedFrom: 'visa_rule', derivedVisa: visa };
}

function exemption(
  rule: PublicTransitRule,
  input: TransitCheckInput,
): { applied?: string; wouldHelp?: string[] } {
  const visas = input.heldVisas;
  const res = input.heldResidence;
  const applied =
    rule.exemptVisas.find((v) => visas?.includes(v)) ??
    rule.exemptResidence.find((v) => res?.includes(v));
  if (applied) return { applied };
  const any = rule.exemptVisas.length + rule.exemptResidence.length > 0;
  if (any && (visas === null || visas === undefined) && (res === null || res === undefined))
    return { wouldHelp: [...new Set([...rule.exemptVisas, ...rule.exemptResidence])] };
  return {};
}

function verdictForRule(
  rule: PublicTransitRule,
  c: TransitConnection,
  input: TransitCheckInput,
): Verdict {
  const reasons: TransitReason[] = [];
  const needs = (base: TransitVerdict): Verdict => {
    const ex = exemption(rule, input);
    if (ex.applied) return { verdict: 'ok', reasons, rule, exemptionApplied: ex.applied };
    if (ex.wouldHelp)
      return { verdict: 'conditional', reasons, rule, exemptionWouldHelp: ex.wouldHelp };
    return { verdict: base, reasons, rule };
  };
  switch (rule.type) {
    case 'airside_ok': {
      if (rule.conditions.sameTerminalOnly) {
        const a = c.inLeg.toTerminal;
        const b = c.outLeg.fromTerminal;
        if (!a || !b || a !== b) {
          if (a && b) reasons.push('terminal_change');
          return { verdict: 'conditional', reasons, rule };
        }
      }
      return { verdict: 'ok', reasons, rule };
    }
    case 'airside_visa_required':
      return needs('visa_required');
    case 'landside_visa_required':
      if (rule.scenario === 'both') reasons.push('no_airside_transit');
      return needs('visa_required');
    case 'visa_free_transit_hours': {
      if (c.layoverMinutes === null) return { verdict: 'conditional', reasons, rule };
      if (rule.maxHours !== null && c.layoverMinutes > rule.maxHours * 60) {
        reasons.push('max_hours_exceeded');
        return needs('visa_required');
      }
      return { verdict: 'ok', reasons, rule };
    }
    case 'eta_required':
      return needs('eta_required');
  }
}

function evaluate(
  input: TransitCheckInput,
  ctx: TransitContext,
  c: TransitConnection,
  country: string,
  scenario: TransitScenario,
): Verdict {
  const schengen = ctx.schengen.has(country);
  let rule = matchTransitRule(
    ctx.rules,
    input.passport,
    { airport: c.airport, country, schengen },
    scenario,
    input.travelDate,
  );
  if (rule && !ruleFits(rule, scenario)) rule = undefined;
  if (rule) return verdictForRule(rule, c, input);
  return deriveFromVisaRule(ctx.visaType(country), scenario);
}

/** Schengen entry: the verdict comes from the entry state's visa rule (a Schengen visa). */
function schengenEntryVerdict(
  input: TransitCheckInput,
  ctx: TransitContext,
  country: string,
): Verdict {
  if (input.heldVisas?.includes('SCHENGEN') || input.heldResidence?.includes('SCHENGEN'))
    return { verdict: 'ok', reasons: ['schengen_entry'], exemptionApplied: 'SCHENGEN' };
  const visa = ctx.visaType(country);
  const d = deriveFromVisaRule(visa, 'landside');
  return { ...d, reasons: ['schengen_entry'] };
}

/** Checks every connection of a route. Pure; rules must be published ones. */
export function checkTransit(
  input: TransitCheckInput,
  ctx: TransitContext,
): TransitConnectionResult[] {
  const tz = ctx.airportTimeZone ?? (() => null);
  const results: TransitConnectionResult[] = [];
  const conns = transitConnections(input.slices, tz);
  const sliceEntry = new Map<number, string>();

  input.slices.forEach((legs, s) => {
    // Technical stops in a country without airside transit (scenario both rule) → a line.
    for (const leg of legs) {
      for (const stop of leg.stops ?? []) {
        const country = ctx.airportCountry(stop);
        if (!country || country === input.passport) continue;
        const rule = matchTransitRule(
          ctx.rules,
          input.passport,
          { airport: stop, country, schengen: ctx.schengen.has(country) },
          'airside',
          input.travelDate,
        );
        if (rule?.scenario === 'both' && rule.type !== 'airside_ok')
          results.push({
            airport: stop,
            country,
            slice: s,
            layoverMinutes: null,
            scenario: 'airside',
            reasons: ['technical_stop'],
            verdict: 'conditional',
            rule,
            technicalStop: true,
          });
      }
    }
  });

  for (const c of conns) {
    const legs = input.slices[c.slice] ?? [];
    const last = legs[legs.length - 1];
    const destCountry = last ? ctx.airportCountry(last.to) : null;
    const country = ctx.airportCountry(c.airport);
    const base: Pick<
      TransitConnectionResult,
      'airport' | 'country' | 'slice' | 'layoverMinutes' | 'nextAirport'
    > = {
      airport: c.airport,
      country,
      slice: c.slice,
      layoverMinutes: c.layoverMinutes,
      ...(c.airportChange ? { nextAirport: c.nextAirport } : {}),
    };

    // Landside reasons (airport change, separate tickets, leaving, long or night layover).
    const landside: TransitReason[] = [];
    if (c.airportChange) landside.push('airport_change');
    const ta = c.inLeg.ticket;
    const tb = c.outLeg.ticket;
    if (ta !== undefined && tb !== undefined && ta !== tb) landside.push('separate_tickets');
    if (input.leavesAirport || c.inLeg.leavesAfter) landside.push('leaves_airport');
    if (c.layoverMinutes !== null && c.layoverMinutes >= TRANSIT_LANDSIDE_HOURS * 60)
      landside.push('long_layover');
    if (c.overnight) landside.push('overnight');
    const ticketUnknown = (ta === undefined || tb === undefined) && landside.length === 0;

    if (!country) {
      results.push({
        ...base,
        scenario: landside.length ? 'landside' : 'airside',
        reasons: landside,
        verdict: 'unknown',
      });
      continue;
    }
    const area = ctx.schengen.has(country) ? ('SCHENGEN' as const) : undefined;
    const withArea = area ? { area } : {};

    // 1. Home country: nothing to check.
    if (country === input.passport) {
      results.push({
        ...base,
        ...withArea,
        scenario: 'landside',
        reasons: [],
        verdict: 'ok',
        skipped: 'home_country',
      });
      continue;
    }
    // 2. Destination country: the destination visa rule covers it.
    if (destCountry && country === destCountry) {
      results.push({
        ...base,
        ...withArea,
        scenario: 'landside',
        reasons: [],
        verdict: 'ok',
        skipped: 'destination_entry',
      });
      continue;
    }
    // 3. Schengen entry on an internal leg or before a Schengen destination.
    if (area) {
      const entered = sliceEntry.get(c.slice);
      if (entered) {
        results.push({
          ...base,
          ...withArea,
          scenario: 'landside',
          reasons: [],
          verdict: 'ok',
          skipped: 'schengen_internal',
          entryCountry: entered,
        });
        continue;
      }
      const nextCountry = ctx.airportCountry(c.outLeg.to);
      const internal = !!nextCountry && ctx.schengen.has(nextCountry);
      const destSchengen = !!destCountry && ctx.schengen.has(destCountry);
      if (internal || destSchengen) {
        sliceEntry.set(c.slice, country);
        const v = schengenEntryVerdict(input, ctx, country);
        results.push({
          ...base,
          area,
          scenario: 'landside',
          entryCountry: country,
          ...v,
          reasons: [...landside, ...v.reasons],
        });
        continue;
      }
    }

    let scenario: TransitScenario = landside.length ? 'landside' : 'airside';
    let v = evaluate(input, ctx, c, country, scenario);
    const reasons = [...landside];
    // A rule's own maximum (e.g. airside up to 24 h) turns a longer layover into landside.
    if (
      scenario === 'airside' &&
      v.rule?.maxHours != null &&
      v.rule.type === 'airside_ok' &&
      c.layoverMinutes !== null &&
      c.layoverMinutes > v.rule.maxHours * 60
    ) {
      reasons.push('max_hours_exceeded');
      scenario = 'landside';
      v = evaluate(input, ctx, c, country, scenario);
    }
    const result: TransitConnectionResult = {
      ...base,
      ...withArea,
      scenario,
      ...v,
      reasons: [...reasons, ...v.reasons.filter((r) => !reasons.includes(r))],
    };
    if (ticketUnknown && scenario === 'airside') {
      const alt = evaluate(input, ctx, c, country, 'landside');
      result.reasons = ['ticket_unknown', ...result.reasons];
      result.alternate = {
        scenario: 'landside',
        verdict: alt.verdict,
        reasons: alt.reasons,
        ...(alt.rule ? { rule: alt.rule } : {}),
        ...(alt.derivedFrom ? { derivedFrom: alt.derivedFrom } : {}),
      };
    }
    results.push(result);
  }
  return results;
}

/** Worst verdict and the count of connections that need a look (skipped ones left out). */
export function summarizeTransit(results: readonly TransitConnectionResult[]): TransitSummary {
  const counted = results.filter((r) => !r.skipped);
  let verdict: TransitVerdict | null = null;
  for (const r of counted) verdict = verdict ? worseVerdict(verdict, r.verdict) : r.verdict;
  return { verdict, connections: counted.length, airports: counted.map((r) => r.airport) };
}

/** Verdicts that need the traveller to act (badge on cards, booking acknowledgement). */
export const needsTransitAction = (v: TransitVerdict | null) =>
  v === 'visa_required' || v === 'eta_required';
/**
 * Connections that need the booking acknowledgement and the reminder: a visa / ETA, or an
 * exemption that would help while the held-visa question is still unanswered (owner, 31 Dec 2026).
 */
export const transitActionResult = (
  results: readonly TransitConnectionResult[],
): TransitConnectionResult | undefined =>
  results.find(
    (r) =>
      !r.skipped &&
      (needsTransitAction(r.verdict) ||
        (r.verdict === 'conditional' && !!r.exemptionWouldHelp?.length)),
  );
export const resultsNeedTransitAction = (results: readonly TransitConnectionResult[]) =>
  !!transitActionResult(results);
/** Verdicts shown on compact surfaces (cards, list chips). */
export const showsTransitChip = (v: TransitVerdict | null) =>
  v === 'visa_required' || v === 'eta_required' || v === 'conditional';
