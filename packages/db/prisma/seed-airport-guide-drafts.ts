import { createHash } from 'node:crypto';
import { AIRPORT_SEED_VERIFIER, CONTENT_LOCALES } from '@travelapp/core';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import {
  AIRPORT_DRAFT_VERIFIED_AT,
  AIRPORT_DRAFT_VERIFIER,
  airportGuideDrafts,
  airportSourceGaps,
  type AirportGuideDraft,
  type AirportSourceGap,
} from '../src/fixtures/airport-guide-drafts';

/**
 * Writes the airport guide drafts (`fixtures/airport-guide-drafts.ts`) over the owner airports
 * that are still the untouched seed skeleton. Drafts only: `status`, `published`, `publishedAt`,
 * `routeCheck` and the transit rules are never touched, so nothing becomes visible to users.
 * Idempotent; an airport an admin edited (content differs from both the skeleton and the draft)
 * or published is kept as it is.
 */

const json = (v: unknown) => v as Prisma.InputJsonValue;
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const loc = (raw: unknown) => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return CONTENT_LOCALES.map((l) => (typeof o[l] === 'string' ? (o[l] as string).trim() : ''));
};

/** Seed user that adds the airport source hosts to the admin allowlist. */
export const AIRPORT_HOST_ADDER = 'seed:airport-sources';

/** Verifiers whose airports the seed may still rewrite (nobody has verified them). */
const SEED_VERIFIERS = new Set<string>([AIRPORT_SEED_VERIFIER, AIRPORT_DRAFT_VERIFIER]);

interface AirportShape {
  terminals: unknown;
  cityNote: unknown;
  officialUrl: string | null;
  sourceUrl: string;
  adminNote: string | null;
  transport: {
    kind: string;
    title: unknown;
    text: unknown;
    priceMin: number | null;
    priceMax: number | null;
    currency: string | null;
    durationMin: number | null;
    officialUrl: string | null;
    sourceUrl: string;
  }[];
}

/** Content fingerprint of an airport working copy (what an admin can edit, names aside). */
export function airportFingerprint(a: AirportShape): string {
  return hash([
    loc(a.terminals),
    loc(a.cityNote),
    a.officialUrl,
    a.sourceUrl,
    a.adminNote,
    a.transport.map((t) => [
      t.kind,
      loc(t.title),
      loc(t.text),
      t.priceMin,
      t.priceMax,
      t.currency,
      t.durationMin,
      t.officialUrl,
      t.sourceUrl,
    ]),
  ]);
}

/** What `seedAirports` creates for an owner airport (no content, empty source). */
const SKELETON: AirportShape = {
  terminals: null,
  cityNote: null,
  officialUrl: null,
  sourceUrl: '',
  adminNote: null,
  transport: [],
};

const gapShape = (g: AirportSourceGap): AirportShape => ({ ...SKELETON, adminNote: g.adminNote });

/** Hosts used by the drafts' source URLs (the watcher and `canPublishAirport` read them). */
export function airportDraftHosts(drafts: readonly AirportGuideDraft[] = airportGuideDrafts) {
  const hosts = new Set<string>();
  for (const d of drafts)
    for (const u of [d.sourceUrl, ...d.transport.map((t) => t.sourceUrl)])
      hosts.add(new URL(u).hostname.toLowerCase());
  return [...hosts].sort();
}

/** Adds the drafts' official hosts to the admin allowlist (an existing entry is kept). */
export async function seedAirportSourceHosts(
  prisma: PrismaClient,
  drafts: readonly AirportGuideDraft[] = airportGuideDrafts,
): Promise<number> {
  const existing = new Set(
    (await prisma.guideSourceHost.findMany({ select: { host: true } })).map((h) => h.host),
  );
  const missing = airportDraftHosts(drafts).filter((h) => !existing.has(h));
  if (missing.length)
    await prisma.guideSourceHost.createMany({
      data: missing.map((host) => ({
        host,
        sourceKind: 'national_mfa',
        addedBy: AIRPORT_HOST_ADDER,
      })),
      skipDuplicates: true,
    });
  return missing.length;
}

export interface AirportDraftSeedResult {
  written: number;
  unchanged: number;
  kept: number;
  missing: number;
  notesWritten: number;
  hostsAdded: number;
}

export async function seedAirportGuideDrafts(
  prisma: PrismaClient,
  drafts: readonly AirportGuideDraft[] = airportGuideDrafts,
  gaps: readonly AirportSourceGap[] = airportSourceGaps,
): Promise<AirportDraftSeedResult> {
  const out: AirportDraftSeedResult = {
    written: 0,
    unchanged: 0,
    kept: 0,
    missing: 0,
    notesWritten: 0,
    hostsAdded: await seedAirportSourceHosts(prisma, drafts),
  };
  const skeleton = airportFingerprint(SKELETON);

  const load = (code: string) =>
    prisma.airport.findUnique({
      where: { code },
      include: { transport: { orderBy: { order: 'asc' } } },
    });
  /** Nobody verified, published or reviewed it (status is draft, no snapshot). */
  const untouched = (r: NonNullable<Awaited<ReturnType<typeof load>>>) =>
    SEED_VERIFIERS.has(r.verifiedBy) &&
    r.status === 'draft' &&
    r.published === null &&
    r.publishedAt === null;

  for (const d of drafts) {
    const row = await load(d.code);
    if (!row) {
      out.missing++;
      continue;
    }
    const current = airportFingerprint(row);
    if (current === airportFingerprint(d)) {
      out.unchanged++;
      continue;
    }
    if (!untouched(row) || current !== skeleton) {
      out.kept++;
      continue;
    }
    await prisma.$transaction(async (tx) => {
      await tx.airport.update({
        where: { code: d.code },
        data: {
          terminals: json(d.terminals),
          cityNote: d.cityNote ? json(d.cityNote) : undefined,
          officialUrl: d.officialUrl,
          sourceUrl: d.sourceUrl,
          adminNote: d.adminNote,
          lastVerifiedAt: AIRPORT_DRAFT_VERIFIED_AT,
          verifiedBy: AIRPORT_DRAFT_VERIFIER,
        },
      });
      await tx.airportTransport.deleteMany({ where: { airportCode: d.code } });
      await tx.airportTransport.createMany({
        data: d.transport.map((t, order) => ({
          airportCode: d.code,
          order,
          kind: t.kind,
          title: json(t.title),
          text: json(t.text),
          priceMin: t.priceMin,
          priceMax: t.priceMax,
          currency: t.currency,
          durationMin: t.durationMin,
          officialUrl: t.officialUrl,
          sourceUrl: t.sourceUrl,
        })),
      });
    });
    out.written++;
  }

  // Airports without a readable source: only the admin note (why nothing was drafted).
  for (const g of gaps) {
    const row = await load(g.code);
    if (!row) {
      out.missing++;
      continue;
    }
    const current = airportFingerprint(row);
    if (current === airportFingerprint(gapShape(g))) {
      out.unchanged++;
      continue;
    }
    if (!untouched(row) || current !== skeleton) {
      out.kept++;
      continue;
    }
    await prisma.airport.update({ where: { code: g.code }, data: { adminNote: g.adminNote } });
    out.notesWritten++;
  }
  return out;
}
