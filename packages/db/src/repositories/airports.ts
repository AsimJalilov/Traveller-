import {
  AIRPORT_SEED,
  AIRPORT_SEED_VERIFIER,
  AZAL_ROUTE_NOTE,
  EUROPE_LIST_NOTE,
  canPublishAirport,
  buildAirportSnapshot,
  needsReview,
  parseAirportSnapshot,
  type AirportCreateInput,
  type AirportInput,
  type AirportPublishProblem,
  type AirportRecord,
  type AirportSnapshot,
  type AirportTransitRuleInput,
  type GuideSourceHostEntry,
} from '@travelapp/core';
import { Prisma, type PrismaClient } from '../generated/prisma/client';
import { sourceHosts } from './visa-guides';

type Db = PrismaClient;

const include = {
  transport: { orderBy: { order: 'asc' } },
  transitRules: { orderBy: { passportCountryCode: 'asc' } },
} satisfies Prisma.AirportInclude;
export type AirportRow = Prisma.AirportGetPayload<{ include: typeof include }>;

// ---------- Seed ----------

/**
 * Creates the seeded airports that are missing (never overwrites admin edits): hidden drafts
 * with names only, `seed-draft` verifier and an empty source ("needs admin input"). AZAL
 * candidates get `routeCheck = needed` and the admin note; the owner's Europe list gets its own
 * note and no route check. Returns how many were created.
 */
export async function seedAirports(db: Db, now = new Date()): Promise<number> {
  const { count } = await db.airport.createMany({
    data: AIRPORT_SEED.map((a) => ({
      code: a.code,
      cityCode: a.cityCode,
      countryCode: a.countryCode,
      timeZone: a.timeZone,
      name: a.name,
      city: a.city,
      status: 'draft' as const,
      sourceUrl: '',
      lastVerifiedAt: now,
      verifiedBy: AIRPORT_SEED_VERIFIER,
      adminNote: a.azalCandidate ? AZAL_ROUTE_NOTE : a.group === 'europe' ? EUROPE_LIST_NOTE : null,
      routeCheck: a.azalCandidate ? ('needed' as const) : null,
    })),
    skipDuplicates: true,
  });
  return count;
}

// ---------- Read (users) ----------

/** Published snapshots of the given airports (drafts and broken snapshots are left out). */
export async function publishedAirports(
  db: Db,
  codes: readonly string[],
): Promise<Map<string, AirportSnapshot>> {
  if (codes.length === 0) return new Map();
  const rows = await db.airport.findMany({
    where: { code: { in: [...codes] }, published: { not: Prisma.DbNull } },
    select: { code: true, published: true },
  });
  const out = new Map<string, AirportSnapshot>();
  for (const r of rows) {
    const s = parseAirportSnapshot(r.published);
    if (s) out.set(r.code, s);
  }
  return out;
}

export async function publishedAirport(db: Db, code: string): Promise<AirportSnapshot | null> {
  return (await publishedAirports(db, [code.toUpperCase()])).get(code.toUpperCase()) ?? null;
}

/** Every published airport (pickers, sitemap), by code. */
export async function publishedAirportList(db: Db): Promise<AirportSnapshot[]> {
  const rows = await db.airport.findMany({
    where: { published: { not: Prisma.DbNull } },
    select: { published: true, updatedAt: true },
    orderBy: { code: 'asc' },
  });
  return rows.flatMap((r) => parseAirportSnapshot(r.published) ?? []);
}

/** Codes, city and country codes of every airport row (city / country maps, trip validation). */
export function airportCodes(db: Db) {
  return db.airport.findMany({
    select: { code: true, cityCode: true, countryCode: true },
    orderBy: { code: 'asc' },
  });
}

// ---------- Admin ----------

export type AirportReview = 'source_changed' | 'source_unreachable' | 'stale' | null;

function reviewOf(
  a: { reviewReason: AirportReview; published: unknown; lastVerifiedAt: Date },
  now: Date,
): AirportReview {
  if (a.reviewReason) return a.reviewReason;
  return a.published != null && needsReview(a.lastVerifiedAt, now) ? 'stale' : null;
}

export type TransitState = 'verified' | 'draft' | 'none';

/** Admin list: every airport with its status, review flag and content counts. */
export async function listAirports(db: Db, now = new Date()) {
  const rows = await db.airport.findMany({
    include: {
      transitRules: { select: { verifiedBy: true, sourceUrl: true } },
      _count: { select: { transport: true } },
    },
    orderBy: { code: 'asc' },
  });
  return rows.map((a) => {
    const verified = a.transitRules.some(
      (r) => r.verifiedBy && r.verifiedBy !== AIRPORT_SEED_VERIFIER && r.sourceUrl,
    );
    const transit: TransitState = verified ? 'verified' : a.transitRules.length ? 'draft' : 'none';
    return {
      code: a.code,
      cityCode: a.cityCode,
      countryCode: a.countryCode,
      name: a.name,
      city: a.city,
      status: a.status,
      review: reviewOf(a, now),
      hasPublished: a.published != null,
      neverVerified: a.verifiedBy === AIRPORT_SEED_VERIFIER,
      adminNote: a.adminNote,
      routeCheck: a.routeCheck,
      transportCount: a._count.transport,
      transit,
      updatedAt: a.updatedAt,
    };
  });
}
export type AdminAirportRow = Awaited<ReturnType<typeof listAirports>>[number];

/** Dashboard tile: route checks left, review flags, published / total. */
export async function airportStats(db: Db, now = new Date()) {
  const rows = await listAirports(db, now);
  return {
    total: rows.length,
    routeCheck: rows.filter((r) => r.routeCheck === 'needed').length,
    review: rows.filter((r) => r.review).length,
    published: rows.filter((r) => r.hasPublished).length,
  };
}

export function getAirport(db: Db, code: string): Promise<AirportRow | null> {
  return db.airport.findUnique({ where: { code: code.toUpperCase() }, include });
}

export class DuplicateAirportError extends Error {
  constructor(readonly code: string) {
    super(`Airport ${code} exists`);
  }
}

function airportData(input: AirportInput) {
  return {
    cityCode: input.cityCode,
    countryCode: input.countryCode,
    timeZone: input.timeZone,
    name: input.name,
    city: input.city,
    terminals: input.terminals,
    cityNote: input.cityNote,
    officialUrl: input.officialUrl,
    sourceUrl: input.sourceUrl,
    adminNote: input.adminNote,
  };
}

const transportRows = (code: string, input: AirportInput) =>
  input.transport.map((t, order) => ({
    airportCode: code,
    order,
    kind: t.kind,
    title: t.title,
    text: t.text,
    priceMin: t.priceMin,
    priceMax: t.priceMax,
    currency: t.currency,
    durationMin: t.durationMin,
    officialUrl: t.officialUrl,
    sourceUrl: t.sourceUrl,
  }));

/** An airport added by hand (no route check). */
export async function createAirport(
  db: Db,
  input: AirportCreateInput,
  by: string,
  now = new Date(),
) {
  if (await db.airport.findUnique({ where: { code: input.code }, select: { code: true } }))
    throw new DuplicateAirportError(input.code);
  await db.$transaction(async (tx) => {
    await tx.airport.create({
      data: {
        code: input.code,
        ...airportData(input),
        status: 'draft',
        lastVerifiedAt: now,
        verifiedBy: by,
      },
    });
    const rows = transportRows(input.code, input);
    if (rows.length) await tx.airportTransport.createMany({ data: rows });
  });
}

/**
 * Saves the working copy (transport rows replaced in order). Users keep seeing the last
 * published snapshot until an admin publishes again.
 */
export async function saveAirport(db: Db, code: string, input: AirportInput) {
  await db.$transaction(async (tx) => {
    await tx.airport.update({ where: { code }, data: { ...airportData(input), status: 'draft' } });
    await tx.airportTransport.deleteMany({ where: { airportCode: code } });
    const rows = transportRows(code, input);
    if (rows.length) await tx.airportTransport.createMany({ data: rows });
  });
}

/** Saves a transit rule; it is unverified (hidden) until an admin presses "Təsdiqlə". */
export async function saveTransitRule(
  db: Db,
  code: string,
  input: AirportTransitRuleInput,
  now = new Date(),
) {
  const data = {
    status: input.status,
    conditions: input.conditions,
    maxHours: input.maxHours,
    sourceUrl: input.sourceUrl,
    reviewNote: input.reviewNote,
    lastVerifiedAt: now,
    verifiedBy: AIRPORT_SEED_VERIFIER,
    verifiedByUserId: null,
  };
  await db.$transaction([
    db.airportTransitRule.upsert({
      where: {
        passportCountryCode_airportCode: {
          passportCountryCode: input.passportCountryCode,
          airportCode: code,
        },
      },
      create: { passportCountryCode: input.passportCountryCode, airportCode: code, ...data },
      update: data,
    }),
    db.airport.update({ where: { code }, data: { status: 'draft' } }),
  ]);
}

export async function verifyTransitRule(
  db: Db,
  id: string,
  by: { name: string; userId: string },
  now = new Date(),
) {
  const rule = await db.airportTransitRule.update({
    where: { id },
    data: { verifiedBy: by.name, verifiedByUserId: by.userId, lastVerifiedAt: now },
  });
  await db.airport.update({ where: { code: rule.airportCode }, data: { status: 'draft' } });
  return rule.airportCode;
}

export async function deleteTransitRule(db: Db, id: string) {
  const rule = await db.airportTransitRule.delete({ where: { id } });
  await db.airport.update({ where: { code: rule.airportCode }, data: { status: 'draft' } });
  return rule.airportCode;
}

export function recordOf(a: AirportRow): AirportRecord {
  return {
    code: a.code,
    cityCode: a.cityCode,
    countryCode: a.countryCode,
    timeZone: a.timeZone,
    name: a.name,
    city: a.city,
    terminals: a.terminals,
    cityNote: a.cityNote,
    officialUrl: a.officialUrl,
    sourceUrl: a.sourceUrl,
    routeCheck: a.routeCheck,
    transport: a.transport,
    transitRules: a.transitRules,
  };
}

/** Problems that block publishing (route check, languages, sources, prices). */
export async function publishProblems(
  db: Db,
  a: AirportRow,
  hosts?: readonly GuideSourceHostEntry[],
): Promise<AirportPublishProblem[]> {
  return canPublishAirport(recordOf(a), hosts ?? (await sourceHosts(db)));
}

export type AirportPublishResult =
  { ok: true } | { ok: false; problems: AirportPublishProblem[] } | { ok: false; notFound: true };

/** Writes the snapshot users see (only with a clean problem list). Never automatic. */
export async function publishAirport(
  db: Db,
  code: string,
  by: string,
  now = new Date(),
): Promise<AirportPublishResult> {
  const a = await getAirport(db, code);
  if (!a) return { ok: false, notFound: true };
  const problems = await publishProblems(db, a);
  if (problems.length) return { ok: false, problems };
  await db.airport.update({
    where: { code: a.code },
    data: {
      published: buildAirportSnapshot(recordOf(a)) as Prisma.InputJsonValue,
      status: 'published',
      publishedAt: now,
      publishedBy: by,
      lastVerifiedAt: now,
      verifiedBy: by,
      reviewReason: null,
      reviewSince: null,
    },
  });
  return { ok: true };
}

/**
 * Hides the airport from users. `publishedAt` stays, so an airport that was ever published can
 * never be deleted (owner decision 1).
 */
export async function unpublishAirport(db: Db, code: string) {
  await db.airport.update({
    where: { code },
    data: { published: Prisma.DbNull, status: 'draft' },
  });
}

/**
 * Confirms AZAL candidates (only rows with `routeCheck = needed`). The admin note keeps its
 * text with "təsdiqləndi {date} {admin}" appended. Never publishes.
 */
export async function confirmRoutes(
  db: Db,
  codes: readonly string[],
  by: string,
  now = new Date(),
) {
  const rows = await db.airport.findMany({
    where: { code: { in: [...codes] } },
    select: { code: true, routeCheck: true, adminNote: true },
  });
  const confirmed: string[] = [];
  const skipped: string[] = codes.filter((c) => !rows.some((r) => r.code === c));
  for (const r of rows) {
    if (r.routeCheck !== 'needed') {
      skipped.push(r.code);
      continue;
    }
    const stamp = `təsdiqləndi ${now.toISOString().slice(0, 10)} ${by}`;
    const note = r.adminNote ? `${r.adminNote} — ${stamp}` : stamp;
    await db.airport.update({
      where: { code: r.code },
      data: {
        routeCheck: 'confirmed',
        routeCheckedBy: by,
        routeCheckedAt: now,
        adminNote: note.slice(0, 500),
      },
    });
    confirmed.push(r.code);
  }
  return { confirmed, skipped };
}

/** How many trips use each airport as a picked transit or arrival airport. */
export async function tripUsage(db: Db, codes: readonly string[]) {
  const out = new Map<string, number>();
  for (const code of codes) {
    const n = await db.trip.count({
      where: { OR: [{ transitAirports: { has: code } }, { arrivalAirport: code }] },
    });
    if (n) out.set(code, n);
  }
  return out;
}

export type NotDeleted = {
  code: string;
  reason: 'published' | 'wasPublished' | 'trips';
  trips?: number;
};

/**
 * Deletes airports that were never published and that no trip uses; the rest are listed with
 * the reason (partial success, never silently all-or-nothing).
 */
export async function deleteAirports(db: Db, codes: readonly string[]) {
  const rows = await db.airport.findMany({
    where: { code: { in: [...codes] } },
    select: { code: true, published: true, publishedAt: true },
  });
  const usage = await tripUsage(
    db,
    rows.map((r) => r.code),
  );
  const notDeleted: NotDeleted[] = [];
  const deletable: string[] = [];
  for (const r of rows) {
    if (r.published != null) notDeleted.push({ code: r.code, reason: 'published' });
    else if (r.publishedAt) notDeleted.push({ code: r.code, reason: 'wasPublished' });
    else if (usage.get(r.code))
      notDeleted.push({ code: r.code, reason: 'trips', trips: usage.get(r.code) });
    else deletable.push(r.code);
  }
  if (deletable.length) await db.airport.deleteMany({ where: { code: { in: deletable } } });
  return { deleted: deletable, notDeleted };
}

// ---------- Source watcher ----------

/** Source URLs of airports, transport rows and transit rules (watched with the visa guide). */
export async function airportSourceUrls(db: Db): Promise<string[]> {
  const [airports, transport, rules] = await Promise.all([
    db.airport.findMany({ where: { sourceUrl: { not: '' } }, select: { sourceUrl: true } }),
    db.airportTransport.findMany({
      where: { sourceUrl: { not: '' } },
      select: { sourceUrl: true },
      distinct: ['sourceUrl'],
    }),
    db.airportTransitRule.findMany({ select: { sourceUrl: true }, distinct: ['sourceUrl'] }),
  ]);
  return [...new Set([...airports, ...transport, ...rules].map((r) => r.sourceUrl))];
}

/** Flags the airports using a URL (`source_changed` wins over `source_unreachable`). */
export async function flagAirports(
  db: Db,
  url: string,
  reason: 'source_changed' | 'source_unreachable',
  now = new Date(),
): Promise<number> {
  const keep =
    reason === 'source_changed'
      ? { OR: [{ reviewReason: null }, { reviewReason: { not: 'source_changed' as const } }] }
      : { OR: [{ reviewReason: null }, { reviewReason: 'stale' as const }] };
  const { count } = await db.airport.updateMany({
    where: {
      AND: [
        {
          OR: [
            { sourceUrl: url },
            { transport: { some: { sourceUrl: url } } },
            { transitRules: { some: { sourceUrl: url } } },
          ],
        },
        keep,
      ],
    },
    data: { reviewReason: reason, reviewSince: now },
  });
  return count;
}

export async function airportOpenFlags(db: Db) {
  const [changed, unreachable] = await Promise.all([
    db.airport.count({ where: { reviewReason: 'source_changed' } }),
    db.airport.count({ where: { reviewReason: 'source_unreachable' } }),
  ]);
  return { changed, unreachable };
}
