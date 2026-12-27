import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AIRPORT_SEED,
  AIRPORT_SEED_VERIFIER,
  AZAL_ROUTE_NOTE,
  EUROPE_LIST_NOTE,
  airportCreateSchema,
  airportTransitRuleInputSchema,
  tripInputSchema,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/airports';
import * as trips from '../src/repositories/trips';
import { AIRPORT_DRAFT_VERIFIER } from '../src/fixtures/airport-guide-drafts';

const hasDb = !!process.env.DATABASE_URL;
const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });
const SRC = 'https://www.gov.uk/test-airport-guide';
// Test-owned codes (not in the seed list).
const A = 'QQB';
const B = 'QQC';
const C = 'QQD';
const CODES = [A, B, C];

const create = (code: string, over: Record<string, unknown> = {}) =>
  airportCreateSchema.parse({
    code,
    cityCode: code,
    countryCode: 'TM',
    timeZone: 'Asia/Ashgabat',
    name: all(`Airport ${code}`),
    city: all(`City ${code}`),
    terminals: all('One terminal'),
    officialUrl: SRC,
    sourceUrl: SRC,
    transport: [
      {
        kind: 'bus',
        title: all('Bus'),
        text: all('Every 30 min'),
        priceMin: '1',
        priceMax: '2',
        currency: 'USD',
        sourceUrl: SRC,
      },
    ],
    ...over,
  });

describe.skipIf(!hasDb)('airport repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let userId = '';
  const cleanup = () => db.airport.deleteMany({ where: { code: { in: CODES } } });

  beforeAll(async () => {
    await cleanup();
    userId = (await db.user.create({ data: { email: `ap-${Date.now()}@example.test` } })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await cleanup();
    await db.$disconnect();
  });

  it('seed rows are hidden drafts with no content and the AZAL note on candidates', async () => {
    await repo.seedAirports(db);
    const rows = await db.airport.findMany({
      where: { code: { in: AIRPORT_SEED.map((s) => s.code) } },
      include: { transport: true, transitRules: true },
    });
    expect(rows).toHaveLength(AIRPORT_SEED.length);
    for (const r of rows) {
      expect(r.transitRules).toHaveLength(0);
      // Plain skeletons have no content; owner airports may hold an agent draft (part B), which
      // is still an unpublished draft (airport-guide-drafts.test.ts covers its content).
      if (r.verifiedBy === AIRPORT_SEED_VERIFIER) {
        expect(r.terminals).toBeNull();
        expect(r.transport).toHaveLength(0);
      }
      if (
        (r.verifiedBy === AIRPORT_SEED_VERIFIER || r.verifiedBy === AIRPORT_DRAFT_VERIFIER) &&
        r.publishedAt === null
      ) {
        expect(r.status).toBe('draft');
        expect(r.published).toBeNull();
      }
    }
    const nak = rows.find((r) => r.code === 'NAJ');
    // The AZAL draft seed may add a reason after the note (no readable source); the note stays first.
    expect(nak).toMatchObject({ routeCheck: 'needed' });
    expect(nak?.adminNote?.startsWith(AZAL_ROUTE_NOTE)).toBe(true);
    // The owner's Europe list: no route check, its own note (unless an admin edited it).
    const mad = rows.find((r) => r.code === 'MAD');
    expect(mad).toMatchObject({ status: 'draft', routeCheck: null, published: null });
    if (mad?.verifiedBy === AIRPORT_SEED_VERIFIER) expect(mad.adminNote).toBe(EUROPE_LIST_NOTE);
    expect(rows.filter((r) => r.countryCode === 'ES').length).toBeGreaterThanOrEqual(10);
    // Seeding again creates nothing new.
    expect(await repo.seedAirports(db)).toBe(0);
  });

  it('drafts are invisible; publish needs a clean problem list; edits wait for republish', async () => {
    await repo.createAirport(db, create(A), 'admin@example.test');
    expect(await repo.publishedAirport(db, A)).toBeNull();
    await expect(repo.createAirport(db, create(A), 'x')).rejects.toBeInstanceOf(
      repo.DuplicateAirportError,
    );

    // Missing language blocks publishing.
    await repo.saveAirport(db, A, create(A, { name: { az: 'Yalnız az' } }));
    const blocked = await repo.publishAirport(db, A, 'admin@example.test');
    expect(blocked.ok).toBe(false);
    expect(await repo.publishedAirport(db, A)).toBeNull();

    await repo.saveAirport(db, A, create(A));
    expect(await repo.publishAirport(db, A, 'admin@example.test')).toEqual({ ok: true });
    expect((await repo.publishedAirport(db, A))?.name.az).toBe(`Airport ${A} az`);

    // Edit after publish: users keep the old snapshot until "Dərc et".
    await repo.saveAirport(db, A, create(A, { name: all('Renamed') }));
    expect((await repo.publishedAirport(db, A))?.name.az).toBe(`Airport ${A} az`);
    await repo.publishAirport(db, A, 'admin@example.test');
    expect((await repo.publishedAirport(db, A))?.name.az).toBe('Renamed az');
  });

  it('transit rules: saved rules are hidden until verified, then shown after republish', async () => {
    const rule = airportTransitRuleInputSchema.parse({
      passportCountryCode: 'AZ',
      status: 'airside_ok',
      conditions: all('Stay airside'),
      maxHours: '24',
      sourceUrl: SRC,
    });
    await repo.saveTransitRule(db, A, rule);
    await repo.publishAirport(db, A, 'admin@example.test');
    expect((await repo.publishedAirport(db, A))?.transitRules ?? []).toHaveLength(0);
    const id = (await db.airportTransitRule.findFirstOrThrow({ where: { airportCode: A } })).id;
    await repo.verifyTransitRule(db, id, { name: 'admin@example.test', userId });
    await repo.publishAirport(db, A, 'admin@example.test');
    const snap = await repo.publishedAirport(db, A);
    expect(snap?.transitRules).toHaveLength(1);
    expect(JSON.stringify(snap)).not.toMatch(/verifiedBy|lastVerifiedAt|reviewNote|adminNote/);
  });

  it('route check blocks publishing; confirmRoutes only touches needed rows and keeps the note', async () => {
    await repo.createAirport(db, create(B), 'admin@example.test');
    await db.airport.update({
      where: { code: B },
      data: { routeCheck: 'needed', adminNote: AZAL_ROUTE_NOTE },
    });
    const r = await repo.publishAirport(db, B, 'admin@example.test');
    expect(
      r.ok === false && 'problems' in r && r.problems.some((p) => p.code === 'routeCheck'),
    ).toBe(true);
    const c = await repo.confirmRoutes(db, [B, A, 'ZZZ'], 'admin@example.test');
    expect(c.confirmed).toEqual([B]);
    expect(c.skipped.sort()).toEqual([A, 'ZZZ'].sort());
    const b = await db.airport.findUniqueOrThrow({ where: { code: B } });
    expect(b.routeCheck).toBe('confirmed');
    expect(b.adminNote).toContain(AZAL_ROUTE_NOTE);
    expect(b.adminNote).toContain('təsdiqləndi');
    expect(b.status).toBe('draft');
  });

  it('trip picks: stored, exported, kept off deleted airports; delete rules', async () => {
    await repo.createAirport(db, create(C), 'admin@example.test');
    const input = tripInputSchema('2000-01-01').parse({
      destinationCode: 'GE',
      originAirport: 'GYD',
      startDate: '2027-05-01',
      endDate: '2027-05-05',
      travelers: 1,
      style: 'budget',
    });
    const trip = await trips.createTrip(db, userId, input, {
      today: '2027-03-01',
      limit: 30,
      airports: { arrivalAirport: null, transitAirports: [C, B] },
    });
    expect((await db.trip.findUniqueOrThrow({ where: { id: trip.id } })).transitAirports).toEqual([
      C,
      B,
    ]);
    const exported = JSON.stringify(await exportUserData(db, userId));
    expect(exported).toContain(C);

    // A published (A), ever-published or trip-used (C) airport is not deleted; B is not used by
    // trips once its pick is removed.
    await trips.setTripAirports(db, userId, trip.id, {
      arrivalAirport: null,
      transitAirports: [C],
    });
    const d = await repo.deleteAirports(db, [A, B, C]);
    expect(d.deleted).toEqual([B]);
    expect(d.notDeleted.map((n) => [n.code, n.reason]).sort()).toEqual(
      [
        [A, 'published'],
        [C, 'trips'],
      ].sort(),
    );
    await repo.unpublishAirport(db, A);
    expect(await repo.publishedAirport(db, A)).toBeNull();
    const again = await repo.deleteAirports(db, [A]);
    expect(again.notDeleted[0]?.reason).toBe('wasPublished');

    // Deleting the account removes the trip and its picks.
    await db.trip.deleteMany({ where: { userId } });
    expect((await repo.deleteAirports(db, [C])).deleted).toEqual([C]);
  });
});
