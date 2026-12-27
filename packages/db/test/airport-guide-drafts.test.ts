import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AIRPORT_LIMITS,
  AIRPORT_SEED,
  AIRPORT_SEED_VERIFIER,
  AZAL_ROUTE_NOTE,
  BUILTIN_GUIDE_HOSTS,
  CONTENT_LOCALES,
  EUROPE_LIST_NOTE,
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
  AZAL_SOURCE_HOSTS,
  azalGuideDrafts,
  azalSourceGaps,
} from '../src/fixtures/airport-guide-drafts-azal';
import {
  EUROPE_SOURCE_HOSTS,
  europeGuideDrafts,
  europeSourceGaps,
} from '../src/fixtures/airport-guide-drafts-europe';
import {
  AIRPORT_HOST_ADDER,
  allAirportGuideDrafts,
  allAirportSourceGaps,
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

  it('covers each AZAL candidate once, each Europe-list airport once, and all 136 together', () => {
    const azal = [...azalGuideDrafts.map((d) => d.code), ...azalSourceGaps.map((g) => g.code)];
    const candidates = AIRPORT_SEED.filter((a) => a.azalCandidate).map((a) => a.code);
    expect(candidates).toHaveLength(34);
    expect([...azal].sort()).toEqual([...candidates].sort());
    const all = [
      ...allAirportGuideDrafts.map((d) => d.code),
      ...allAirportSourceGaps.map((g) => g.code),
    ];
    expect(new Set(all).size).toBe(all.length);
    const europe = [
      ...europeGuideDrafts.map((d) => d.code),
      ...europeSourceGaps.map((g) => g.code),
    ];
    const listed = AIRPORT_SEED.filter((a) => a.group === 'europe').map((a) => a.code);
    expect(listed).toHaveLength(93);
    expect([...europe].sort()).toEqual([...listed].sort());
    const seeded = AIRPORT_SEED.map((a) => a.code);
    expect([...all].sort()).toEqual(seeded.sort());
    expect(all).toHaveLength(136);
  });

  it('keeps the Europe list note first in every Europe-list admin note, no route check', () => {
    for (const n of [...europeGuideDrafts, ...europeSourceGaps]) {
      expect(n.adminNote.startsWith(EUROPE_LIST_NOTE), n.code).toBe(true);
      expect(n.adminNote).not.toContain(AZAL_ROUTE_NOTE);
    }
  });

  it('keeps the AZAL route note first in every AZAL admin note', () => {
    for (const n of [...azalGuideDrafts, ...azalSourceGaps])
      expect(n.adminNote.startsWith(AZAL_ROUTE_NOTE), n.code).toBe(true);
  });

  it('pass canPublishAirport (only publishing itself is left to an admin)', () => {
    for (const d of allAirportGuideDrafts) {
      expect(canPublishAirport(recordOf(d), SEEDED_HOSTS), d.code).toEqual([]);
    }
  });

  it('fit the admin editor schema and its limits in all four languages', () => {
    for (const d of allAirportGuideDrafts) {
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
    for (const g of allAirportSourceGaps)
      expect(g.adminNote.length).toBeLessThanOrEqual(AIRPORT_LIMITS.adminNote);
  });

  it('uses only https sources on the owner-allowed hosts, never a refused system', () => {
    const allowed = new Set<string>([
      ...AIRPORT_SOURCE_HOSTS,
      ...AZAL_SOURCE_HOSTS,
      ...EUROPE_SOURCE_HOSTS,
    ]);
    for (const d of allAirportGuideDrafts) {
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
    for (const d of allAirportGuideDrafts) {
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
    for (const d of [...azalGuideDrafts, ...europeGuideDrafts])
      if (d.transport.some((t) => t.priceBasis === 'estimate'))
        expect(d.adminNote, d.code).toMatch(/Estimate \(not from official page\)/);
  });

  it('lists as earlier drafts only first-pass content that the second pass replaced', () => {
    const changed = ['GYD', 'IST', 'DXB', 'AUH', 'KUT'];
    for (const d of airportGuideDrafts)
      expect(EARLIER_AIRPORT_DRAFT_FINGERPRINTS.has(airportFingerprint(d)), d.code).toBe(
        !changed.includes(d.code),
      );
    for (const d of [...azalGuideDrafts, ...europeGuideDrafts])
      expect(EARLIER_AIRPORT_DRAFT_FINGERPRINTS.has(airportFingerprint(d)), d.code).toBe(false);
  });

  it('third pass: drafts the gaps other official sources could fill, keeps the rest as gaps', () => {
    const azalGapCodes = azalSourceGaps.map((g) => g.code).sort();
    const stillGaps = ['NAJ', 'GNJ', 'GBB', 'LLK', 'ZTU', 'FZL', 'ZZE', 'BJV', 'JED', 'LED'];
    stillGaps.push('ALA', 'FRU', 'CDG', 'BEG', 'URC');
    expect(azalGapCodes).toEqual(stillGaps.sort());
    for (const c of ['PKX', 'ADB', 'TAS', 'TLV'])
      expect(
        azalGuideDrafts.some((d) => d.code === c),
        c,
      ).toBe(true);
    expect(europeSourceGaps).toHaveLength(18);
    const filled = ['BRU', 'STR', 'BUD', 'LJU', 'SOF', 'CTA', 'CPH', 'VNO', 'RIX', 'SJJ', 'KEF'];
    filled.push('VCE', 'BGY', 'AMS', 'LIN', 'PMO', 'PSA', 'SKG', 'ZAG', 'ZRH', 'HEL', 'KIV');
    for (const c of filled) {
      const d = must(europeGuideDrafts.find((x) => x.code === c));
      expect(d.transport.length, c).toBeGreaterThan(0);
      // The airport's own site was blocked, so the source is another official host.
      expect(new URL(d.sourceUrl).hostname, c).not.toBe(new URL(d.officialUrl).hostname);
    }
    // Thin drafts got more rows; AUH has terminals from the official tourism authority.
    const auh = must(airportGuideDrafts.find((d) => d.code === 'AUH'));
    expect(auh.terminals).not.toBeNull();
    expect(auh.transport.length).toBeGreaterThanOrEqual(3);
    expect(must(europeGuideDrafts.find((d) => d.code === 'LIS')).transport).toHaveLength(2);
    // Seven domestic Azerbaijani airports: no official transport source found, gap note only.
    for (const c of ['NAJ', 'GNJ', 'GBB', 'LLK', 'ZTU', 'FZL', 'ZZE'])
      expect(must(azalSourceGaps.find((g) => g.code === c)).adminNote).toMatch(/Second pass/);
  });

  it('makes no transit or visa claim anywhere', () => {
    for (const d of allAirportGuideDrafts) {
      expect(d).not.toHaveProperty('transitRules');
      const text = JSON.stringify([d.terminals, d.cityNote, d.transport, d.adminNote]);
      expect(text, d.code).not.toMatch(TRANSIT_WORDS);
    }
    expect(JSON.stringify(allAirportSourceGaps)).not.toMatch(TRANSIT_WORDS);
  });
});

const hasDb = !!process.env.DATABASE_URL;
// Test-owned codes (not in the seed list); the seeded owner airports are never changed here.
const A = 'QQG';
const B = 'QQH';
// AZAL-candidate skeletons (route note + routeCheck needed), test-owned codes.
const C = 'QQJ';
const D = 'QQK';
// Europe-list skeletons (Europe list note, no route check), test-owned codes.
const E = 'QQL';
const F = 'QQM';
// A Europe-list airport holding an earlier gap note (test-owned code).
const G = 'QQN';

describe.skipIf(!hasDb)('airport guide drafts (seed integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const gyd = must(airportGuideDrafts.find((d) => d.code === 'GYD'));
  const drafts = [{ ...gyd, code: A }];
  const gaps = [{ code: B, adminNote: 'source blocked (test)' }];
  const seedRow = must(AIRPORT_SEED.find((a) => a.code === 'GYD'));
  const skeleton = (code: string, azal = false, europe = false) =>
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
        ...(azal ? { adminNote: AZAL_ROUTE_NOTE, routeCheck: 'needed' as const } : {}),
        ...(europe ? { adminNote: EUROPE_LIST_NOTE } : {}),
      },
    });
  const cleanup = () => db.airport.deleteMany({ where: { code: { in: [A, B, C, D, E, F, G] } } });

  beforeAll(async () => {
    await cleanup();
    await skeleton(A);
    await skeleton(B);
    await skeleton(C, true);
    await skeleton(D, true);
    await skeleton(E, false, true);
    await skeleton(F, false, true);
    await skeleton(G, false, true);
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
  it('writes AZAL drafts and gap notes over untouched AZAL skeletons, routeCheck stays needed', async () => {
    const lhr = must(azalGuideDrafts.find((d) => d.code === 'LHR'));
    const gap = must(azalSourceGaps[0]);
    const azalDrafts = [{ ...lhr, code: C }];
    const azalGaps = [{ ...gap, code: D }];
    const first = await seedAirportGuideDrafts(db, azalDrafts, azalGaps);
    expect(first).toMatchObject({ written: 1, notesWritten: 1, kept: 0 });

    const c = must(await repo.getAirport(db, C));
    expect(c).toMatchObject({
      status: 'draft',
      published: null,
      routeCheck: 'needed',
      verifiedBy: AIRPORT_DRAFT_VERIFIER,
      sourceUrl: lhr.sourceUrl,
      adminNote: lhr.adminNote,
    });
    expect(c.transport).toHaveLength(lhr.transport.length);
    // Only the route check is left before an admin may publish.
    expect(await repo.publishProblems(db, c)).toEqual([{ code: 'routeCheck' }]);
    const d = must(await db.airport.findUnique({ where: { code: D } }));
    expect(d).toMatchObject({ adminNote: gap.adminNote, routeCheck: 'needed', sourceUrl: '' });
    expect(await db.guideSourceHost.count({ where: { host: 'www.heathrow.com' } })).toBe(1);

    const again = await seedAirportGuideDrafts(db, azalDrafts, azalGaps);
    expect(again).toMatchObject({ written: 0, notesWritten: 0, unchanged: 2 });

    // An admin confirming the route (note stamped) or editing is never overwritten.
    await db.airport.update({
      where: { code: C },
      data: { routeCheck: 'confirmed', adminNote: `${lhr.adminNote} — confirmed (test)` },
    });
    await db.airport.update({ where: { code: D }, data: { adminNote: 'admin wrote this' } });
    const third = await seedAirportGuideDrafts(db, azalDrafts, azalGaps);
    expect(third).toMatchObject({ written: 0, notesWritten: 0, kept: 2 });
    expect(must(await db.airport.findUnique({ where: { code: C } })).routeCheck).toBe('confirmed');
    expect(must(await db.airport.findUnique({ where: { code: D } })).adminNote).toBe(
      'admin wrote this',
    );
  });

  it('writes Europe-list drafts and gap notes over untouched Europe skeletons, routeCheck stays null', async () => {
    const mad = must(europeGuideDrafts.find((d) => d.code === 'MAD'));
    const gap = must(europeSourceGaps[0]);
    const euDrafts = [{ ...mad, code: E }];
    const euGaps = [{ ...gap, code: F }];
    const first = await seedAirportGuideDrafts(db, euDrafts, euGaps);
    expect(first).toMatchObject({ written: 1, notesWritten: 1, kept: 0 });

    const e = must(await repo.getAirport(db, E));
    expect(e).toMatchObject({
      status: 'draft',
      published: null,
      publishedAt: null,
      routeCheck: null,
      verifiedBy: AIRPORT_DRAFT_VERIFIER,
      sourceUrl: mad.sourceUrl,
      adminNote: mad.adminNote,
    });
    expect(e.transport).toHaveLength(mad.transport.length);
    expect(e.transitRules).toEqual([]);
    expect(await repo.publishProblems(db, e)).toEqual([]);
    const f = must(await db.airport.findUnique({ where: { code: F } }));
    expect(f).toMatchObject({ adminNote: gap.adminNote, routeCheck: null, sourceUrl: '' });
    expect(await db.guideSourceHost.count({ where: { host: 'www.aena.es' } })).toBe(1);

    const again = await seedAirportGuideDrafts(db, euDrafts, euGaps);
    expect(again).toMatchObject({ written: 0, notesWritten: 0, unchanged: 2 });

    // Admin edits are never overwritten.
    await db.airport.update({
      where: { code: E },
      data: { cityNote: { az: 'Admin', en: 'Admin', ru: 'Admin', tr: 'Admin' } },
    });
    await db.airport.update({ where: { code: F }, data: { adminNote: 'admin wrote this' } });
    const third = await seedAirportGuideDrafts(db, euDrafts, euGaps);
    expect(third).toMatchObject({ written: 0, notesWritten: 0, kept: 2 });
    expect(must(await db.airport.findUnique({ where: { code: E } })).cityNote).toMatchObject({
      az: 'Admin',
    });
    expect(must(await db.airport.findUnique({ where: { code: F } })).adminNote).toBe(
      'admin wrote this',
    );
  });
  it('upgrades an untouched earlier gap note to the new draft, never an edited one', async () => {
    const gap = must(europeSourceGaps[0]);
    const gapNote = [{ ...gap, code: G }];
    expect(await seedAirportGuideDrafts(db, [], gapNote)).toMatchObject({ notesWritten: 1 });
    const bru = must(europeGuideDrafts.find((d) => d.code === 'BRU'));
    const draft = [{ ...bru, code: G }];
    // Not listed as earlier: the gap note stays.
    expect(await seedAirportGuideDrafts(db, draft, [])).toMatchObject({ written: 0, kept: 1 });
    const earlier = new Set([airportFingerprint(must(await repo.getAirport(db, G)))]);
    expect(await seedAirportGuideDrafts(db, draft, [], earlier)).toMatchObject({ written: 1 });
    const g = must(await repo.getAirport(db, G));
    expect(g).toMatchObject({ status: 'draft', published: null, routeCheck: null });
    expect(g.sourceUrl).toBe(bru.sourceUrl);
    expect(g.transport).toHaveLength(bru.transport.length);
    expect(await seedAirportGuideDrafts(db, draft, [], earlier)).toMatchObject({ unchanged: 1 });
  });
});
