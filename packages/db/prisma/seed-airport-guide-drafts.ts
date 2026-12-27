import { createHash } from 'node:crypto';
import {
  AIRPORT_SEED_VERIFIER,
  AZAL_ROUTE_NOTE,
  CONTENT_LOCALES,
  EUROPE_LIST_NOTE,
} from '@travelapp/core';
import { Prisma, type PrismaClient } from '../src/generated/prisma/client';
import {
  AIRPORT_DRAFT_VERIFIED_AT,
  AIRPORT_DRAFT_VERIFIER,
  airportGuideDrafts,
  airportSourceGaps,
  type AirportGuideDraft,
  type AirportSourceGap,
} from '../src/fixtures/airport-guide-drafts';
import { azalGuideDrafts, azalSourceGaps } from '../src/fixtures/airport-guide-drafts-azal';
import { europeGuideDrafts, europeSourceGaps } from '../src/fixtures/airport-guide-drafts-europe';

/** Every draft the seed writes: the owner's 9 airports, the 34 AZAL candidates and the 93 Europe-list airports. */
export const allAirportGuideDrafts: readonly AirportGuideDraft[] = [
  ...airportGuideDrafts,
  ...azalGuideDrafts,
  ...europeGuideDrafts,
];
/** Every airport left without content (admin note only). */
export const allAirportSourceGaps: readonly AirportSourceGap[] = [
  ...airportSourceGaps,
  ...azalSourceGaps,
  ...europeSourceGaps,
];

/**
 * Writes the airport guide drafts (`fixtures/airport-guide-drafts.ts` for the owner's 9,
 * `fixtures/airport-guide-drafts-azal.ts` for the 34 AZAL candidates, `fixtures/airport-guide-drafts-europe.ts`
 * for the 93 Europe-list airports) over airports that are still the untouched seed skeleton (bare,
 * with the AZAL route note or with the Europe list note) or an earlier, unedited agent draft. Drafts only: `status`, `published`, `publishedAt`,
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

/**
 * Fingerprints of earlier agent drafts (first pass, 27 Dec 2026, before the owner allowed more
 * hosts). An owner airport still holding one of these, untouched by an admin, gets the current
 * draft; anything else an admin may have written is kept.
 */
export const EARLIER_AIRPORT_DRAFT_FINGERPRINTS: ReadonlySet<string> = new Set([
  '221285bffc08aef07d5687d8f16310844fbbb102d6b610aabd6e31d98d5859b7', // AUH (admin note only)
  '45beb99d24df0bd02918f96fabc17f9bd6bd33fc19ea2e7cfb3994d6f2f21b6d', // DOH
  '87fadb4f8819c1932da076abfe6ea325ce16bfe2380290072928449c35362174', // DXB
  '2565da269c74238831cabb949aa3298a03cff9e86da84d1ff9338c13699eb00a', // GYD
  '47cba9ffee28cfd94e514d8aad6110d5fa8a38242243474d0e2959a34013061b', // IST
  'a1c16db0f2f4e9fd16ae72afed28f1ca0e2dc3b3548e750e79c223a6a6789677', // KUT (admin note only)
  '6ed4140cfd06e8456b81929e44a7cb9769277f3632e6a42897b3831034c81c2d', // SAW
  '4eb7aa54f16b3fb74bb4ae83f710d13ac861ce6999b4ef2113aee269ff5c1327', // SHJ
  '511b4418f6a934969aee77e0f7b55bca2963ff6d832f21626b5829110bf22507', // TBS
]);

/** What `seedAirports` creates for an AZAL candidate (only the route note). */
const AZAL_SKELETON: AirportShape = { ...SKELETON, adminNote: AZAL_ROUTE_NOTE };

/** What `seedAirports` creates for a Europe-list airport (only the Europe list note). */
const EUROPE_SKELETON: AirportShape = { ...SKELETON, adminNote: EUROPE_LIST_NOTE };

const gapShape = (g: AirportSourceGap): AirportShape => ({ ...SKELETON, adminNote: g.adminNote });

/** Hosts used by the drafts' source URLs (the watcher and `canPublishAirport` read them). */
export function airportDraftHosts(drafts: readonly AirportGuideDraft[] = allAirportGuideDrafts) {
  const hosts = new Set<string>();
  for (const d of drafts)
    for (const u of [d.sourceUrl, ...d.transport.map((t) => t.sourceUrl)])
      hosts.add(new URL(u).hostname.toLowerCase());
  return [...hosts].sort();
}

/** Adds the drafts' official hosts to the admin allowlist (an existing entry is kept). */
export async function seedAirportSourceHosts(
  prisma: PrismaClient,
  drafts: readonly AirportGuideDraft[] = allAirportGuideDrafts,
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
  drafts: readonly AirportGuideDraft[] = allAirportGuideDrafts,
  gaps: readonly AirportSourceGap[] = allAirportSourceGaps,
  earlier: ReadonlySet<string> = EARLIER_AIRPORT_DRAFT_FINGERPRINTS,
): Promise<AirportDraftSeedResult> {
  const out: AirportDraftSeedResult = {
    written: 0,
    unchanged: 0,
    kept: 0,
    missing: 0,
    notesWritten: 0,
    hostsAdded: await seedAirportSourceHosts(prisma, drafts),
  };
  const skeletons = new Set([
    airportFingerprint(SKELETON),
    airportFingerprint(AZAL_SKELETON),
    airportFingerprint(EUROPE_SKELETON),
  ]);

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
    if (!untouched(row) || (!skeletons.has(current) && !earlier.has(current))) {
      out.kept++;
      continue;
    }
    await prisma.$transaction(async (tx) => {
      await tx.airport.update({
        where: { code: d.code },
        data: {
          terminals: d.terminals ? json(d.terminals) : Prisma.DbNull,
          cityNote: d.cityNote ? json(d.cityNote) : Prisma.DbNull,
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
    if (!untouched(row) || (!skeletons.has(current) && !earlier.has(current))) {
      out.kept++;
      continue;
    }
    await prisma.airport.update({ where: { code: g.code }, data: { adminNote: g.adminNote } });
    out.notesWritten++;
  }
  return out;
}
