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
 * Fingerprints of earlier agent drafts and gap notes (first pass, 27 Dec 2026, before the owner
 * allowed more hosts; third pass, when other official sources filled gaps and thin drafts). An
 * airport still holding one of these, untouched by an admin, gets the current draft or note;
 * anything else an admin may have written is kept.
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
  // Third pass (27 Dec 2026, other official sources): the drafts and gap notes it replaced —
  // AUH, LIS, OPO, the 4 AZAL and 22 Europe gaps now drafted, and gap notes with a second-pass reason.
  '5144a86be3bef9706ac14b78a820b57550b50a7b1d7184fcb819d555bb678268', // ADB
  'f0d7f165a6a2f45a884094d67ddbdc6c598f914ddba20814a25c11e46a1f5c36', // AMS
  '0bf76c54ff635eccb99241b2a3560a47f527cec3cf7c2c946963203d89bfdeb8', // AUH
  'f02fdcc5159700536046ba08b9019461dd9755f3f81f1da1d1ad8d3ab9d68406', // BEG
  'eee1e4d7be3d6c644a26047118291574b2e8308df94446f8d14e1ed22674e189', // BGY
  '60b6ecf55a75ec22dfeddff102f6991a6e1f1cb43adf454bf759c1e2e97d034d', // BRS
  '27c214f734e093998359f99d74991a269c57a9c2ff7aae9c901976571336a25d', // BRU
  'd25d28ec779be4d3bdf85e042516a97eb405f446f628615224ff07711ce626e2', // BTS
  '4923398881d753c90b3490f8aecd5dc80df4f2be3f702611a684ef0743aab719', // BUD
  '949c1ce49f499ce7dd788faae25467e7bf183fc5faf34f55c55484016b7b2cdf', // CDG
  '3f36851c0f77a57794a276f58d2b6cd36f6d6cf5d9d8fa219a0a1ae76997d32d', // CIA
  '449ea1fa235700818e21d4a5b6feb0ad09ca6ca2cd34eb0bda2f3b49ae00a975', // CPH
  'c104ca4b773c6fa276e075d24003fbd57edb0ca00ac34186897e1d75cfc2730f', // CTA
  '62eb7a9e05c3bf474d3e2e6342ed5019682f54af4b07afe7341c23f370e8ca0f', // FNC
  '0f885591959d9c396653c623516641871d514675ea64b8d98da7a6fa65c655ee', // FRU
  '34f9063f3261408c14d57b86dacb6decb6246f230f515ff7b0bd2628c2422269', // FZL
  'a84cf8e4273775636eb7493d349f50c77eec3579ec89fb0ba0836b488e9454d2', // GBB
  '009dd7126d436b518e1013f03d188e66867d9bddd3562eb71b345b53ef27af3f', // GLA
  'db74750be199a72053a1019bc08a51d8e03a799b4ded34d67ecf2af317de3d6f', // GNJ
  '282c977100c713a2d21a24d61737342ec935b65b7006771d88f19edba2684641', // HEL
  '6eebd81840823321192c538e422b81633cae14ae67e73ee169e30bcc0f6f073d', // HER
  'ba23c68cbeabe91987c836e603c7ff0b28e5cf21f5ca232e5549c75bbca7a7de', // JED
  '38a816097c4b783c2b42025565d09bc4b5866538fc7f2efc900c6c8e570118e4', // KEF
  'c8fa2942fdc322d94f34fae0df797faf4c1ea705868102fcb364cee961292a7a', // KIV
  '2d31bedb07947408c77ab762be9b874accdf9b7dc4930d2c0c4bbd44e028726b', // LIN
  '7f9ef2a982a8ce9a673370594e1e11d6eb5ef6823ab13d17ee9dfaa028cd983f', // LIS
  '2baf0739b74bbf0fa9ead278a97726a227b7b3afa15c401a8fd144e840e82c2b', // LJU
  'afaf8e1e7ba48a216ee017b7c874954c1be1249d018d0f653cd1b148caf8d513', // LLK
  'ac2f36b8b4532e2f92e7b2ae9206f6573142091b36cb05d035038c2a2584759f', // NAJ
  '51a809f2283294235b326c6e592c7fd9fa0a369591ab6726b99c0e84619309b2', // NTE
  '34e251cd733bea12a2e78d3c49f9622cd141c95ae31d7397efe412f2e124d894', // OPO
  'f9c52700d222a8b4fb6c25865dbf52b2e23bcd442f811793685805aa006c28f5', // ORY
  'fd28961944d256759b72e84b5ecb4d31c40ca6971eb56659bec105d1ee5aa576', // PKX
  '70f4d5ccd631ce852b49573c126fcac0d75e2b4cee7897b934eead94809b346a', // PMO
  'ec589c9f2f4186887b336e4d20793f6d79e0964517987ba6079d828498e82cf7', // PSA
  'b6306055881850c3e3142002e05c901553b642de6cc9504206d7d64a5298c123', // RIX
  '2604128b45cc97874630146142b1e141f2b01bd5efb419ddd9eccd1a3062db95', // SJJ
  'e527dfa809faccf16c2d0f693ff629d9e06a3a1a6a542de4c2c9449e0d1d24a5', // SKG
  'd78b2ef9ab42e4a69731a869068d0b8a10ba4b99c211dc3b58fc35194fcf7778', // SKP
  '50aed04c37db19a1d818cd42147bd866778e9261c74cfaecbecad2caef85d205', // SOF
  '816a1b2a1285bf6edb1bbb519d81e3138b7a5b4b0336ef1842d74179245da8be', // SPU
  '1960999eb32c0acd23b4fa90de123b57b425afc14ab80f7a63c3633a3599a6c2', // STR
  '57879917f33ad7ccb24aeb22a205805c36e3766dc2361ba09745b7302771e8dd', // TAS
  'e56f00ee1af69eaab663b2365c64e343e35b2987584007dbd654d918e5388219', // TIV
  '539a5fa9f5d51a21033a88493a41f72c4f2d79fbc98e2df9a9dd392632ccc3e4', // TLV
  'e7a04a8a3150ed8f964f03ef41a31eb18e52d57005018d770de4957d185d6ebe', // VCE
  '25980a588fc9df0c7f7e725b252e687b21b4884460c17f5e74edb67b6be67111', // VNO
  'e5d24d1ab691b0c944509b20ddc50efa1a59f5c95d5a8a8a23612085d4539baa', // ZAG
  'a3bd8dbcb5d7f88196d96ee9e7b4a92be266ecc9ff24d7a7d2d469b017cca2b9', // ZRH
  '970f75fb2dc0d6e351ee701c660ef14d56b9f6aa16ef09cc23146a3074806934', // ZTU
  '23935c5da1fb977f5c962a4f33bf0f9214b9909e2aa65ccb4b4c85bf38d0e43b', // ZZE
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
