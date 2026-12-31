import 'server-only';
import {
  SUPPORTED_PASSPORTS,
  TRANSIT_LAYOVER_BUCKETS,
  cached,
  checkTransit,
  deserializeHeldVisas,
  isThirdCountryVisa,
  isResidenceCode,
  legsFromConnections,
  legsFromSlices,
  needsTransitAction,
  resultsNeedTransitAction,
  summarizeTransit,
  transitCheckEnabled,
  type HeldVisas,
  type PublicTransitRule,
  type TransitCheckInput,
  type TransitConnectionResult,
  type TransitContext,
  type TransitLayoverBucket,
  type TransitLeg,
  type TransitSummary,
  type TransitVerdict,
} from '@travelapp/core';
import type { Offer } from '@travelapp/core/booking';
import { findAirport } from '@travelapp/core/compensation';
import { getPrisma, transitCheckRepo, transitRepo } from '@travelapp/db';
import { getRedis, getSearchCache } from '@/lib/search/redis';

/**
 * Tranzit viza yoxlaması (spec docs/specs/2026-12-31-transit-visa.md): loads what the pure
 * engine needs (published rules of the passport, Schengen members from CountryGroup data, the
 * passport's visa rules, airport countries and time zones) and runs it for each surface.
 * Request values are never logged or stored; only an anonymous gap counter for `unknown`.
 */

export const transitEnabled = () => transitCheckEnabled();

const RULES_TTL = 600;
const rulesKey = (passport: string) => `transit:rules:${passport}`;

export async function publishedRules(passport: string): Promise<PublicTransitRule[]> {
  return cached(getSearchCache(), rulesKey(passport), RULES_TTL, () =>
    transitRepo.publishedTransitRules(getPrisma(), passport),
  );
}

/** Drops the cached rules of a passport (after publish / save / delete). */
export async function bustTransitRules(passport: string) {
  try {
    await getRedis()?.del(`travelapp:${rulesKey(passport)}`);
  } catch {
    /* cache down: the 10-minute TTL ends it */
  }
}

const globalForTransit = globalThis as unknown as {
  transitStatic?: { at: number; v: transitCheckRepo.TransitStatic };
};

/** Schengen members, airport countries and time zones (10 minutes in memory). */
async function staticData() {
  const hit = globalForTransit.transitStatic;
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.v;
  const v = await transitCheckRepo.loadTransitStatic(getPrisma());
  globalForTransit.transitStatic = { at: Date.now(), v };
  return v;
}

export async function transitContext(passport: string): Promise<TransitContext> {
  const [rules, s, visas] = await Promise.all([
    publishedRules(passport),
    staticData(),
    cached(getSearchCache(), `transit:visa:${passport}`, RULES_TTL, () =>
      transitCheckRepo.passportVisaTypes(getPrisma(), passport),
    ),
  ]);
  return transitCheckRepo.transitContextOf(rules, s, visas);
}

export type TransitSurface = 'checker' | 'search' | 'offer' | 'trip' | 'airport';

export interface TransitOutcome {
  results: TransitConnectionResult[];
  summary: TransitSummary;
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Anonymous counters for the admin "Boşluqlar" tab: no user ids, 31 days. */
async function countChecks(passport: string, results: readonly TransitConnectionResult[]) {
  const redis = getRedis();
  if (!redis) return;
  const day = todayUtc();
  try {
    const m = redis.multi();
    m.incr(`travelapp:transit:checks:${day}`).expire(`travelapp:transit:checks:${day}`, 31 * 86400);
    for (const r of results)
      if (r.verdict === 'unknown' && !r.skipped)
        m.hincrby(`travelapp:transit:gap:${day}`, `${passport}:${r.airport}`, 1);
    m.expire(`travelapp:transit:gap:${day}`, 31 * 86400);
    await m.exec();
  } catch {
    /* counters are best-effort */
  }
}

export async function runTransitCheck(
  input: TransitCheckInput,
  opts: { count?: boolean } = {},
): Promise<TransitOutcome> {
  const ctx = await transitContext(input.passport);
  const results = checkTransit(input, ctx);
  if (opts.count !== false) void countChecks(input.passport, results);
  return { results, summary: summarizeTransit(results) };
}

/** Top gap pairs over the last `days` days (admin). */
export async function topTransitGaps(days: number, limit = 20) {
  const redis = getRedis();
  if (!redis) return { gaps: [], checks: 0, unknown: 0 };
  const totals = new Map<string, number>();
  let checks = 0;
  try {
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
      const h = await redis.hgetall(`travelapp:transit:gap:${d}`);
      for (const [k, v] of Object.entries(h)) totals.set(k, (totals.get(k) ?? 0) + Number(v));
      checks += Number((await redis.get(`travelapp:transit:checks:${d}`)) ?? 0);
    }
  } catch {
    return { gaps: [], checks: 0, unknown: 0 };
  }
  const gaps = [...totals.entries()]
    .map(([k, count]) => {
      const [passport = '', place = ''] = k.split(':');
      return { passport, place, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
  return { gaps, checks, unknown: [...totals.values()].reduce((a, b) => a + b, 0) };
}

// ---------- Inputs ----------

export const passportOrDefault = (p: unknown, fallback = 'AZ') => {
  const v = typeof p === 'string' ? p.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(v) ? v : fallback;
};

export const heldFromTrip = (json: string | null): HeldVisas | null => deserializeHeldVisas(json);

const heldLists = (h: HeldVisas | null) =>
  h
    ? { heldVisas: h.visas as string[], heldResidence: h.residence as string[] }
    : { heldVisas: null, heldResidence: null };

/** Duffel offer (one ticket). */
export function checkOffer(
  offer: Pick<Offer, 'slices'>,
  passport: string,
  held: HeldVisas | null,
  opts: { count?: boolean } = {},
) {
  const day = offer.slices[0]?.segments[0]?.departAt.slice(0, 10) ?? todayUtc();
  return runTransitCheck(
    {
      passport,
      slices: legsFromSlices(offer.slices, 'offer'),
      travelDate: day,
      ...heldLists(held),
    },
    opts,
  );
}

/** Search card: connection airports of the outbound flight, when the provider names them. */
export async function checkQuote(
  q: { origin: string; destination: string; departDate: string; connectionAirports?: string[] },
  passport: string,
): Promise<{ verdict: TransitVerdict | null; airports: string[] } | null> {
  if (!q.connectionAirports?.length) return null;
  const { summary } = await runTransitCheck(
    {
      passport,
      slices: legsFromConnections(q.origin, q.connectionAirports, q.destination),
      travelDate: q.departDate,
      heldVisas: null,
      heldResidence: null,
    },
    { count: false },
  );
  return { verdict: summary.verdict, airports: q.connectionAirports };
}

export const CHECKER_LIMITS = { connections: 3 } as const;

export type CheckerErrorCode =
  'passport' | 'from' | 'to' | 'via' | 'no_connections' | 'date' | 'held';

export interface CheckerInput {
  passport: string;
  from: string;
  to: string;
  via: { airport: string; layover: TransitLayoverBucket; leaves: boolean }[];
  heldVisas: string[] | null;
  heldResidence: string[] | null;
  travelDate: string;
}

const IATA = /^[A-Z]{3}$/;

/** Validates the checker / API body (airports known to the airport table). */
export function parseCheckerInput(
  raw: Record<string, unknown>,
):
  | { ok: true; data: CheckerInput }
  | { ok: false; errors: Partial<Record<string, CheckerErrorCode>> } {
  const errors: Partial<Record<string, CheckerErrorCode>> = {};
  const passport = passportOrDefault(raw.passport, '');
  if (
    !passport ||
    (!(SUPPORTED_PASSPORTS as readonly string[]).includes(passport) && !/^[A-Z]{2}$/.test(passport))
  )
    errors.passport = 'passport';
  const code = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : '');
  const from = code(raw.from);
  const to = code(raw.to);
  if (!IATA.test(from) || !findAirport(from)) errors.from = 'from';
  if (!IATA.test(to) || !findAirport(to)) errors.to = 'to';
  const rawVia = Array.isArray(raw.via) ? raw.via.slice(0, CHECKER_LIMITS.connections + 1) : [];
  const via: CheckerInput['via'] = [];
  rawVia.forEach((v, i) => {
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    const airport = code(o.airport);
    if (!airport) return;
    if (!IATA.test(airport) || !findAirport(airport)) {
      errors[`via.${i}`] = 'via';
      return;
    }
    const layover =
      typeof o.layover === 'string' && o.layover in TRANSIT_LAYOVER_BUCKETS
        ? (o.layover as TransitLayoverBucket)
        : 'unknown';
    via.push({ airport, layover, leaves: o.leaves === true });
  });
  if (via.length > CHECKER_LIMITS.connections) errors.via = 'via';
  if (!via.length && !Object.keys(errors).length) errors.via = 'no_connections';
  const list = (v: unknown, ok: (s: string) => boolean) => {
    if (v === null || v === undefined) return null;
    if (!Array.isArray(v) || v.length > 12) return undefined;
    const out = v.filter((x): x is string => typeof x === 'string').map((x) => x.toUpperCase());
    return out.every(ok) ? [...new Set(out)] : undefined;
  };
  const heldVisas = list(raw.heldVisas, isThirdCountryVisa);
  const heldResidence = list(raw.heldResidence, isResidenceCode);
  if (heldVisas === undefined || heldResidence === undefined) errors.held = 'held';
  const travelDate =
    typeof raw.travelDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.travelDate)
      ? raw.travelDate
      : '';
  if (!travelDate) errors.travelDate = 'date';
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      passport,
      from,
      to,
      via,
      heldVisas: heldVisas ?? null,
      heldResidence: heldResidence ?? null,
      travelDate,
    },
  };
}

/** Checker legs: one ticket unless the traveller says they leave / change airports. */
export function checkerLegs(c: CheckerInput): TransitLeg[][] {
  const points = [c.from, ...c.via.map((v) => v.airport), c.to];
  const legs: TransitLeg[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const from = points[i] ?? '';
    const to = points[i + 1] ?? '';
    const v = c.via[i];
    legs.push({
      from,
      to,
      ticket: 't',
      ...(v ? { layover: { ...TRANSIT_LAYOVER_BUCKETS[v.layover] }, leavesAfter: v.leaves } : {}),
    });
  }
  return [legs];
}

export function runChecker(c: CheckerInput) {
  return runTransitCheck({
    passport: c.passport,
    slices: checkerLegs(c),
    travelDate: c.travelDate,
    heldVisas: c.heldVisas,
    heldResidence: c.heldResidence,
  });
}

// ---------- Trips ----------

export interface TripTransitSource {
  id: string;
  userId: string;
  originAirport: string;
  arrivalAirport: string | null;
  destinationCode: string;
  startDate: string;
  endDate: string;
  transitAirports: string[];
  transitHeldVisas: string | null;
}

export const tripLegs = (trip: TripTransitSource): Promise<TransitLeg[][]> =>
  transitCheckRepo.tripTransitLegs(getPrisma(), trip);

export interface TripTransit extends TransitOutcome {
  passport: string;
  held: HeldVisas | null;
  hasConnections: boolean;
}

export async function checkTripTransit(
  trip: TripTransitSource,
  passport: string,
): Promise<TripTransit> {
  const held = heldFromTrip(trip.transitHeldVisas);
  const slices = await tripLegs(trip);
  const hasConnections = slices.some((s) => s.length > 1 || s.some((l) => l.stops?.length));
  if (!hasConnections)
    return { passport, held, hasConnections, results: [], summary: summarizeTransit([]) };
  const out = await runTransitCheck({
    passport,
    slices,
    travelDate: trip.startDate,
    ...heldLists(held),
  });
  return { passport, held, hasConnections, ...out };
}

/** Airport card line: airside, no times, for the viewer's passport. */
export async function airportTransit(airport: string, passport: string) {
  const ctx = await transitContext(passport);
  const country = ctx.airportCountry(airport);
  if (!country || country === passport) return null;
  // A neutral onward airport (non-Schengen, another country) keeps the engine from treating the
  // airport as the destination or a Schengen entry; only the airport's own rule matters here.
  const onward = country === 'JP' ? 'ICN' : 'NRT';
  const res = checkTransit(
    {
      passport,
      slices: [
        [
          { from: 'ZZZ', to: airport, ticket: 'a' },
          { from: airport, to: onward, ticket: 'a' },
        ],
      ],
      travelDate: todayUtc(),
      heldVisas: null,
      heldResidence: null,
    },
    ctx,
  );
  return res[0] ?? null;
}

/** Trip row → the fields the transit check reads. */
export function tripTransitSource(t: {
  id: string;
  userId: string;
  originAirport: string;
  arrivalAirport: string | null;
  destinationCode: string;
  startDate: Date;
  endDate: Date;
  transitAirports: string[];
  transitHeldVisas: string | null;
}): TripTransitSource {
  return {
    id: t.id,
    userId: t.userId,
    originAirport: t.originAirport,
    arrivalAirport: t.arrivalAirport,
    destinationCode: t.destinationCode,
    startDate: t.startDate.toISOString().slice(0, 10),
    endDate: t.endDate.toISOString().slice(0, 10),
    transitAirports: t.transitAirports,
    transitHeldVisas: t.transitHeldVisas,
  };
}

/** Search cards: verdict per destination for quotes that name their connection airports. */
export async function quoteTransit(
  options: readonly {
    destinationCode: string;
    flight: {
      origin: string;
      destination: string;
      departDate: string;
      connectionAirports?: string[];
    };
  }[],
  passport: string,
): Promise<Map<string, { verdict: TransitVerdict | null; airports: string[] }>> {
  const out = new Map<string, { verdict: TransitVerdict | null; airports: string[] }>();
  if (!transitEnabled()) return out;
  try {
    await Promise.all(
      options.map(async (o) => {
        const r = await checkQuote(o.flight, passport);
        if (r) out.set(o.destinationCode, r);
      }),
    );
  } catch (e) {
    console.warn('[transit] search badges failed:', e instanceof Error ? e.message : e);
  }
  return out;
}

/** Checker link prefilled with the route (results are never in the URL). */
export function checkerHref(
  locale: string,
  q: { passport: string; from: string; to: string; via?: string[] },
) {
  const p = new URLSearchParams({ passport: q.passport, from: q.from, to: q.to });
  if (q.via?.length) p.set('via', q.via.join(','));
  return `/${locale}/transit?${p}`;
}

/**
 * Duffel checkout re-check: true when a connection of the offer needs a visa / ETA for the
 * passport and the traveller did not tick the acknowledgement. Unknown never blocks; a failed
 * check never blocks payment either (the page showed the notice).
 */
export async function offerTransitAckMissing(
  offer: Pick<Offer, 'slices'>,
  passport: string,
  acknowledged: boolean,
): Promise<boolean> {
  if (acknowledged || !transitEnabled()) return false;
  try {
    const { results } = await checkOffer(offer, passport, null, { count: false });
    return resultsNeedTransitAction(results);
  } catch (e) {
    console.warn('[transit] offer re-check failed:', e instanceof Error ? e.message : e);
    return false;
  }
}
