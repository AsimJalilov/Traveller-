import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TRANSIT_SEED_VERIFIER,
  isPublishedTransitRule,
  transitRuleInputSchema,
  transitSourceCheck,
} from '@travelapp/core';
import { isEncrypted } from '@travelapp/core/crypto';
import { createPrismaClient } from '../src/client';
import { seedTransitRuleDrafts, transitRuleDrafts } from '../src/fixtures/transit-rule-drafts';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/transit';
import * as trips from '../src/repositories/trips';

const hasDb = !!process.env.DATABASE_URL;

describe('transit rule drafts', () => {
  it('are hidden drafts for the six passports, typed only where proposed', () => {
    expect(transitRuleDrafts.length).toBeGreaterThanOrEqual(70);
    const keys = transitRuleDrafts.map((r) =>
      [
        r.passportCountryCode,
        r.placeKind,
        r.areaCode,
        r.countryCode,
        r.airportCode,
        r.scenario,
      ].join('|'),
    );
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of transitRuleDrafts) {
      expect(r.verifiedBy).toBe(TRANSIT_SEED_VERIFIER);
      expect(isPublishedTransitRule(r)).toBe(false);
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(r.sourceUrl).not.toMatch(/wikipedia|vfsglobal|tlscontact|bls/i);
      expect(r.adminNote.length).toBeLessThanOrEqual(500);
      expect(['AZ', 'UZ', 'KZ', 'KG', 'GE', 'TR']).toContain(r.passportCountryCode);
      // The engine never sees a draft, but the shape must still fit the admin form.
      expect(
        transitRuleInputSchema.safeParse({ ...r, conditions: {}, sourceUrl: r.sourceUrl }).success,
      ).toBe(true);
    }
    // The research claim about UZ stays an unverified draft with a note to check Annex IV.
    const uz = transitRuleDrafts.find(
      (r) => r.passportCountryCode === 'UZ' && r.areaCode === 'SCHENGEN',
    );
    expect(uz).toMatchObject({ type: 'airside_visa_required' });
    expect(uz?.adminNote).toMatch(/UNVERIFIED/);
    expect(uz?.adminNote).toMatch(/Annex IV/);
    // Unknown places are "needs admin input" (type null).
    expect(transitRuleDrafts.filter((r) => r.type === null).length).toBeGreaterThan(50);
    // US: proposed no-airside rule for every passport.
    expect(
      transitRuleDrafts.filter(
        (r) => r.countryCode === 'US' && r.type === 'landside_visa_required',
      ),
    ).toHaveLength(6);
    // EUR-Lex, EC, gov.uk and travel.state.gov are built-in official hosts.
    expect(transitSourceCheck(uz?.sourceUrl ?? '')).toEqual({ ok: true });
  });
});

describe.skipIf(!hasDb)('transit repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const P = 'ZW';
  const userIds: string[] = [];
  const cleanup = () =>
    db.transitRule.deleteMany({ where: { passportCountryCode: { in: [P, 'ZM'] } } });
  const input = (patch: Record<string, unknown> = {}) =>
    transitRuleInputSchema.parse({
      passportCountryCode: P,
      placeKind: 'area',
      areaCode: 'SCHENGEN',
      scenario: 'airside',
      type: 'airside_visa_required',
      exemptVisas: ['US'],
      sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2009/810/oj',
      ...patch,
    });

  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it('seed creates missing drafts only and never publishes', async () => {
    await seedTransitRuleDrafts(db);
    const again = await seedTransitRuleDrafts(db);
    expect(again).toEqual({ created: 0, updated: 0 });
    expect(await repo.publishedTransitRules(db, 'UZ')).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ areaCode: 'SCHENGEN' })]),
    );
  });

  it('a saved rule is a hidden draft until "Təsdiqlə və dərc et"', async () => {
    const r = await repo.saveTransitRuleDraft(db, input(), { id: null, adminName: 'Admin' });
    expect(r.verifiedBy).toBe('draft:Admin');
    expect(await repo.publishedTransitRules(db, P)).toEqual([]);
    const u = await db.user.create({ data: { email: `transit-repo-${Date.now()}@example.test` } });
    userIds.push(u.id);
    const pub = await repo.verifyAndPublish(db, r.id, { name: 'Admin', userId: u.id }, []);
    expect(pub).toMatchObject({ verifiedBy: 'Admin', verifiedByUserId: u.id, reviewReason: null });
    const list = await repo.publishedTransitRules(db, P);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'airside_visa_required', exemptVisas: ['US'] });
    expect(JSON.stringify(list)).not.toMatch(/verifiedBy|lastVerifiedAt|adminNote/);
    // Saving again as a draft hides it.
    await repo.saveTransitRuleDraft(db, input(), { id: r.id, adminName: 'Admin' });
    expect(await repo.publishedTransitRules(db, P)).toEqual([]);
  });

  it('refuses to publish drafts without type / allowed source, and duplicates', async () => {
    const d = await repo.saveTransitRuleDraft(
      db,
      input({ placeKind: 'country', areaCode: null, countryCode: 'DE', type: '', sourceUrl: '' }),
      { id: null, adminName: 'Admin' },
    );
    await expect(
      repo.verifyAndPublish(db, d.id, { name: 'A', userId: userIds[0] ?? '' }, []),
    ).rejects.toMatchObject({
      problems: [{ code: 'missingType' }, { code: 'missingSource' }],
    });
    const vfs = await repo.saveTransitRuleDraft(
      db,
      input({
        placeKind: 'country',
        areaCode: null,
        countryCode: 'FR',
        sourceUrl: 'https://www.vfsglobal.com/fr',
      }),
      { id: null, adminName: 'Admin' },
    );
    await expect(
      repo.verifyAndPublish(db, vfs.id, { name: 'A', userId: userIds[0] ?? '' }, []),
    ).rejects.toMatchObject({
      problems: [{ code: 'sourceRefused', reason: 'blocked' }],
    });
    await expect(
      repo.saveTransitRuleDraft(
        db,
        input({ placeKind: 'country', areaCode: null, countryCode: 'DE' }),
        {
          id: null,
          adminName: 'Admin',
        },
      ),
    ).rejects.toBeInstanceOf(repo.DuplicateTransitRuleError);
    // The open-ended DE draft overlaps any later range too.
    await expect(
      repo.saveTransitRuleDraft(
        db,
        input({ placeKind: 'country', areaCode: null, countryCode: 'DE', validFrom: '2099-01-01' }),
        { id: null, adminName: 'Admin' },
      ),
    ).rejects.toBeInstanceOf(repo.DuplicateTransitRuleError);
  });

  it('duplicates to other passports as drafts; the watcher flags but keeps rules', async () => {
    const r = await db.transitRule.findFirstOrThrow({
      where: { passportCountryCode: P, areaCode: 'SCHENGEN' },
    });
    expect(await repo.duplicateForPassports(db, r.id, ['ZM', 'ZM', P], 'Admin')).toBe(1);
    const copy = await db.transitRule.findFirstOrThrow({ where: { passportCountryCode: 'ZM' } });
    expect(copy.verifiedBy).toBe('draft:Admin');
    const n = await repo.flagTransitSource(db, r.sourceUrl, 'source_changed');
    expect(n.count).toBeGreaterThanOrEqual(1);
    expect((await db.transitRule.findUniqueOrThrow({ where: { id: r.id } })).reviewReason).toBe(
      'source_changed',
    );
  });

  it('held visas are stored encrypted, exported and removed with the trip', async () => {
    const u = await db.user.create({ data: { email: `transit-held-${Date.now()}@example.test` } });
    userIds.push(u.id);
    const t = await db.trip.create({
      data: {
        userId: u.id,
        destinationCode: 'JP',
        originAirport: 'GYD',
        startDate: new Date('2027-04-01T00:00:00Z'),
        endDate: new Date('2027-04-05T00:00:00Z'),
      },
    });
    expect(
      await trips.setTripHeldVisas(db, u.id, t.id, {
        visas: ['US', 'SCHENGEN'],
        residence: [],
        none: false,
      }),
    ).toBe(true);
    const raw = await db.trip.findUniqueOrThrow({ where: { id: t.id } });
    expect(raw.transitHeldVisas && isEncrypted(raw.transitHeldVisas)).toBe(true);
    expect(raw.transitHeldVisas).not.toContain('SCHENGEN');
    expect((await trips.getTrip(db, u.id, t.id))?.transitHeldVisas).toContain('SCHENGEN');
    const exp = (await exportUserData(db, u.id)) as unknown as {
      trips: { transitHeldVisas: unknown }[];
    };
    expect(exp.trips[0]?.transitHeldVisas).toEqual({
      visas: ['SCHENGEN', 'US'],
      residence: [],
      none: false,
    });
    expect(await trips.setTripHeldVisas(db, 'someone-else', t.id, null)).toBe(false);
    await trips.deleteTrip(db, u.id, t.id);
    expect(await db.trip.findUnique({ where: { id: t.id } })).toBeNull();
  });
});
