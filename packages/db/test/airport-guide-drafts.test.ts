import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AIRPORT_LIMITS,
  AIRPORT_SEED,
  AIRPORT_SEED_VERIFIER,
  BUILTIN_GUIDE_HOSTS,
  CONTENT_LOCALES,
  OWNER_AIRPORT_CODES,
  airportInputSchema,
  canPublishAirport,
  isRefusedGuideSource,
  type AirportRecord,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/airports';
import {
  AIRPORT_DRAFT_VERIFIER,
  AIRPORT_SOURCE_HOSTS,
  airportGuideDrafts,
  airportSourceGaps,
  type AirportGuideDraft,
} from '../src/fixtures/airport-guide-drafts';
import {
  AIRPORT_HOST_ADDER,
  EARLIER_AIRPORT_DRAFT_FINGERPRINTS,
  airportFingerprint,
  airportDraftHosts,
  seedAirportGuideDrafts,
} from '../prisma/seed-airport-guide-drafts';

const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing value');
  return v;
};

const SEEDED_HOSTS = [
  ...BUILTIN_GUIDE_HOSTS,
  ...airportDraftHosts().map((host) => ({ host, sourceKind: 'national_mfa' as const })),
];

const recordOf = (d: AirportGuideDraft): AirportRecord => {
  const seed = AIRPORT_SEED.find((a) => a.code === d.code);
  if (!seed) throw new Error(`no seed row for ${d.code}`);
  return {
    code: d.code,
    cityCode: seed.cityCode,
    countryCode: seed.countryCode,
    timeZone: seed.timeZone,
    name: seed.name,
    city: seed.city,
    terminals: d.terminals,
    cityNote: d.cityNote,
    officialUrl: d.officialUrl,
    sourceUrl: d.sourceUrl,
    routeCheck: null,
    transport: d.transport.map((t, order) => ({ ...t, order })),
    transitRules: [],
  };
};

const urlsOf = (d: AirportGuideDraft) => [
  d.officialUrl,
  d.sourceUrl,
  ...d.transport.flatMap((t) => [t.officialUrl, t.sourceUrl]),
];

// Transit / visa wording in any of the four languages (the drafts must make no such claim).
const TRANSIT_WORDS =
  /transit|tranzit|транзит|aktarma vize|\bvisa\b|\bviza|\bвиз|\bvize|airside|steril/i;

describe('airport guide drafts (fixtures)', () => {
  it('covers each owner airport once, as a draft or as a noted source gap', () => {
    const codes = [
      ...airportGuideDrafts.map((d) => d.code),
      ...airportSourceGaps.map((g) => g.code),
    ];
    expect([...codes].sort()).toEqual([...OWNER_AIRPORT_CODES].sort());
  });

  it('pass canPublishAirport (only publishing itself is left to an admin)', () => {
    for (const d of airportGuideDrafts) {
      expect(canPublishAirport(recordOf(d), SEEDED_HOSTS), d.code).toEqual([]);
    }
  });

  it('fit the admin editor schema and its limits in all four languages', () => {
    for (const d of airportGuideDrafts) {
      const seed = must(AIRPORT_SEED.find((a) => a.code === d.code));
      const r = airportInputSchema.safeParse({
        ...seed,
        ...d,
        transport: d.transport.map((t) => ({
          ...t,
          priceMin: t.priceMin === null ? null : t.priceMin / 100,
          priceMax: t.priceMax === null ? null : t.priceMax / 100,
        })),
      });
      expect(r.success, `${d.code}: ${JSON.stringify(r.error?.issues)}`).toBe(true);
      expect(d.adminNote.length).toBeLessThanOrEqual(AIRPORT_LIMITS.adminNote);
      for (const l of CONTENT_LOCALES) {
        if (d.terminals) expect(d.terminals[l].trim(), `${d.code} ${l}`).not.toBe('');
        for (const t of d.transport) {
          expect(t.title[l].trim()).not.toBe('');
          expect(t.text[l].trim()).not.toBe('');
        }
      }
    }
    for (const g of airportSourceGaps)
      expect(g.adminNote.length).toBeLessThanOrEqual(AIRPORT_LIMITS.adminNote);
  });

  it('uses only https sources on the owner-allowed hosts, never a refused system', () => {
    const allowed = new Set<string>(AIRPORT_SOURCE_HOSTS);
    for (const d of airportGuideDrafts) {
      for (const u of urlsOf(d)) {
        if (u === null) continue;
        expect(u.startsWith('https://'), u).toBe(true);
        expect(allowed.has(new URL(u).hostname), u).toBe(true);
        expect(isRefusedGuideSource(u), u).toBe(false);
      }
      for (const t of d.transport) expect(t.sourceUrl).toMatch(/^https:\/\//);
    }
    for (const h of airportDraftHosts()) expect(allowed.has(h)).toBe(true);
  });

  it('marks prices as ranges with a currency and lists every estimate in the admin note', () => {
    for (const d of airportGuideDrafts) {
      for (const t of d.transport) {
        const priced = t.priceMin !== null || t.priceMax !== null;
        expect(priced, `${d.code} ${t.title.en}`).toBe(t.priceBasis !== null);
        if (!priced) continue;
        expect(t.currency).toMatch(/^[A-Z]{3}$/);
        expect(must(t.priceMin)).toBeLessThanOrEqual(must(t.priceMax));
        // Every row tells users the figure is approximate.
        expect(t.text.az).toMatch(/təxmin/);
      }
      if (d.transport.some((t) => t.priceBasis === 'estimate'))
        expect(d.adminNote).toMatch(/[Ee]stimate/);
    }
  });

  it('lists as earlier drafts only first-pass content that the second pass replaced', () => {
    const changed = ['GYD', 'IST', 'DXB', 'AUH', 'KUT'];
    for (const d of airportGuideDrafts)
      expect(EARLIER_AIRPORT_DRAFT_FINGERPRINTS.has(airportFingerprint(d)), d.code).toBe(
        !changed.includes(d.code),
      );
  });

  it('makes no transit or visa claim anywhere', () => {
    for (const d of airportGuideDrafts) {
      expect(d).not.toHaveProperty('transitRules');
      const text = JSON.stringify([d.terminals, d.cityNote, d.transport, d.adminNote]);
      expect(text, d.code).not.toMatch(TRANSIT_WORDS);
    }
    expect(JSON.stringify(airportSourceGaps)).not.toMatch(TRANSIT_WORDS);
  });
});

const hasDb = !!process.env.DATABASE_URL;
// Test-owned codes (not in the seed list); the seeded owner airports are never changed here.
const A = 'QQG';
const B = 'QQH';

describe.skipIf(!hasDb)('airport guide drafts (seed integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const gyd = must(airportGuideDrafts.find((d) => d.code === 'GYD'));
  const drafts = [{ ...gyd, code: A }];
  const gaps = [{ code: B, adminNote: 'source blocked (test)' }];
  const seedRow = must(AIRPORT_SEED.find((a) => a.code === 'GYD'));
  const skeleton = (code: string) =>
    db.airport.create({
      data: {
        code,
        cityCode: code,
        countryCode: 'AZ',
        timeZone: 'Asia/Baku',
        name: seedRow.name,
        city: seedRow.city,
        status: 'draft',
        sourceUrl: '',
        lastVerifiedAt: new Date(),
        verifiedBy: AIRPORT_SEED_VERIFIER,
      },
    });
  const cleanup = () => db.airport.deleteMany({ where: { code: { in: [A, B] } } });

  beforeAll(async () => {
    await cleanup();
    await skeleton(A);
    await skeleton(B);
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it('writes drafts over untouched skeletons once, never published, and never over admin edits', async () => {
    const first = await seedAirportGuideDrafts(db, drafts, gaps);
    expect(first).toMatchObject({ written: 1, notesWritten: 1, kept: 0 });

    const a = must(await repo.getAirport(db, A));
    expect(a).toMatchObject({
      status: 'draft',
      published: null,
      publishedAt: null,
      routeCheck: null,
      verifiedBy: AIRPORT_DRAFT_VERIFIER,
      sourceUrl: gyd.sourceUrl,
    });
    expect(a.lastVerifiedAt.toISOString()).toBe('2026-12-27T00:00:00.000Z');
    expect(a.transport).toHaveLength(gyd.transport.length);
    expect(a.transitRules).toEqual([]);
    // Ready to publish once an admin presses "Dərc et" (hosts are on the allowlist now).
    expect(await repo.publishProblems(db, a)).toEqual([]);
    const hosts = await db.guideSourceHost.findMany({ where: { host: 'airport.az' } });
    expect(hosts).toHaveLength(1);
    const host = must(hosts[0]);
    if (host.addedBy === AIRPORT_HOST_ADDER) expect(host.sourceKind).toBe('national_mfa');

    const b = await db.airport.findUnique({ where: { code: B } });
    expect(b).toMatchObject({ adminNote: 'source blocked (test)', sourceUrl: '', status: 'draft' });

    const again = await seedAirportGuideDrafts(db, drafts, gaps);
    expect(again).toMatchObject({ written: 0, notesWritten: 0, unchanged: 2, hostsAdded: 0 });

    // An earlier unedited agent draft is upgraded to the current one (second pass).
    const tbs = must(airportGuideDrafts.find((d) => d.code === 'TBS'));
    const next = [{ ...tbs, code: A }];
    const kept = await seedAirportGuideDrafts(db, next, gaps);
    expect(kept).toMatchObject({ written: 0, kept: 1 }); // not listed as an earlier draft
    const earlier = new Set([airportFingerprint(must(await repo.getAirport(db, A)))]);
    const upgraded = await seedAirportGuideDrafts(db, next, gaps, earlier);
    expect(upgraded).toMatchObject({ written: 1, kept: 0 });
    const up = must(await repo.getAirport(db, A));
    expect(up.sourceUrl).toBe(tbs.sourceUrl);
    expect(up.transport).toHaveLength(tbs.transport.length);
    expect(up.status).toBe('draft');
    expect(up.published).toBeNull();

    // An admin edit is kept on the next seed run, even when the old draft was listed as earlier.
    await db.airport.update({
      where: { code: A },
      data: { terminals: { az: 'Admin', en: 'Admin', ru: 'Admin', tr: 'Admin' } },
    });
    await db.airport.update({ where: { code: B }, data: { adminNote: 'admin wrote this' } });
    const third = await seedAirportGuideDrafts(db, next, gaps, earlier);
    expect(third).toMatchObject({ written: 0, notesWritten: 0, kept: 2 });
    expect(must(await db.airport.findUnique({ where: { code: A } })).terminals).toMatchObject({
      az: 'Admin',
    });
    expect(must(await db.airport.findUnique({ where: { code: B } })).adminNote).toBe(
      'admin wrote this',
    );
  });
});
