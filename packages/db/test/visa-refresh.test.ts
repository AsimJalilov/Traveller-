import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MockVisaRuleSource } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/visa-refresh';

// Integration test against the real database. Uses KG-passport rows only and cleans up.
const hasDb = !!process.env.DATABASE_URL;
const P = 'KG';

describe.skipIf(!hasDb)('visa refresh (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const now = new Date('2026-12-20T03:00:00Z');

  const cleanup = async () => {
    await db.visaReviewItem.deleteMany({ where: { passportCountryCode: P } });
    await db.visaRefreshRun.deleteMany({ where: { passportCountryCode: P } });
    await db.visaRule.deleteMany({ where: { passportCountryCode: P } });
  };
  const rule = (
    destinationCode: string,
    verifiedBy: string,
    type = 'visa_free',
    maxStayDays: number | null = 30,
  ) =>
    db.visaRule.create({
      data: {
        passportCountryCode: P,
        destinationCode,
        type: type as 'visa_free',
        maxStayDays,
        sourceUrl: 'https://example.com',
        lastVerifiedAt: new Date('2026-12-01'),
        verifiedBy,
      },
    });
  const get = (code: string) =>
    db.visaRule.findUnique({
      where: {
        passportCountryCode_destinationCode: { passportCountryCode: P, destinationCode: code },
      },
    });

  beforeAll(async () => {
    await cleanup();
    await rule('GE', 'Import: Wikipedia test'); // unchanged at source
    await rule('TR', 'Auto: wikipedia 2026-12-01', 'visa_free', 30); // source says 90 days
    await rule('AE', 'Owner list 2026-12-14', 'visa_free', 90); // person-entered, source disagrees
    await rule('CN', 'Import: Wikipedia test', 'visa_required', null); // source dropped it
    await rule('AL', 'Import: Wikipedia test');
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it('updates job-managed rules, keeps person-entered ones and opens review items', async () => {
    const source = new MockVisaRuleSource([
      { destinationCode: 'GE', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'TR', type: 'visa_free', maxStayDays: 90, evisaUrl: null },
      { destinationCode: 'AE', type: 'visa_on_arrival', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'AL', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'MV', type: 'visa_on_arrival', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'ZZ', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
    ]);
    const s = await repo.runVisaRefresh(db, source, P, now);
    expect(s).toMatchObject({
      status: 'ok',
      updated: 1,
      confirmed: 2,
      added: 1,
      conflicts: 1,
      missing: 1,
    });

    expect(await get('TR')).toMatchObject({ maxStayDays: 90, verifiedBy: 'Auto: mock 2026-12-20' });
    expect((await get('GE'))?.lastVerifiedAt.toISOString()).toBe(now.toISOString());
    expect(await get('AE')).toMatchObject({
      type: 'visa_free',
      maxStayDays: 90,
      verifiedBy: 'Owner list 2026-12-14',
    });
    expect(await get('MV')).toMatchObject({ type: 'visa_on_arrival' });
    expect(await get('ZZ')).toBeNull(); // unknown country is not created

    const items = (await repo.openReviewItems(db)).filter((i) => i.passportCountryCode === P);
    expect(items.map((i) => [i.kind, i.destinationCode]).sort()).toEqual([
      ['conflict', 'AE'],
      ['missing', 'CN'],
    ]);
    const announce = (await repo.runsToAnnounce(db)).filter((r) => r.passportCountryCode === P);
    expect(announce).toHaveLength(1);
    await repo.markAnnounced(
      db,
      announce.map((r) => r.id),
    );
    expect((await repo.runsToAnnounce(db)).some((r) => r.passportCountryCode === P)).toBe(false);
  });

  it('does not duplicate open items and closes them when the source agrees again', async () => {
    const later = new Date('2027-01-05T03:00:00Z');
    const source = new MockVisaRuleSource([
      { destinationCode: 'GE', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'TR', type: 'visa_free', maxStayDays: 90, evisaUrl: null },
      { destinationCode: 'AE', type: 'visa_free', maxStayDays: 90, evisaUrl: null },
      { destinationCode: 'AL', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
      { destinationCode: 'MV', type: 'visa_on_arrival', maxStayDays: 30, evisaUrl: null },
    ]);
    const s = await repo.runVisaRefresh(db, source, P, later);
    expect(s).toMatchObject({ conflicts: 0, missing: 1 });
    const items = (await repo.openReviewItems(db)).filter((i) => i.passportCountryCode === P);
    expect(items.map((i) => [i.kind, i.destinationCode])).toEqual([['missing', 'CN']]);
    await repo.resolveForDestination(db, P, 'CN', 'admin@test');
    expect((await repo.openReviewItems(db)).some((i) => i.passportCountryCode === P)).toBe(false);
  });

  it('records a failed source without touching any rule', async () => {
    const before = await get('GE');
    const s = await repo.runVisaRefresh(
      db,
      new MockVisaRuleSource([], true),
      P,
      new Date('2027-01-20'),
    );
    expect(s.status).toBe('failed');
    expect((await get('GE'))?.lastVerifiedAt).toEqual(before?.lastVerifiedAt);
    const tiny = await repo.runVisaRefresh(
      db,
      new MockVisaRuleSource([
        { destinationCode: 'GE', type: 'visa_free', maxStayDays: 30, evisaUrl: null },
      ]),
      P,
    );
    expect(tiny).toMatchObject({ status: 'failed' });
    expect(tiny.error).toContain('only 1 of');
    const items = (await repo.openReviewItems(db)).filter((i) => i.passportCountryCode === P);
    expect(items.map((i) => i.kind)).toEqual(['source_failed']);
  });

  it('knows when a refresh is due', () => {
    expect(repo.isRefreshDue(null, 15)).toBe(true);
    expect(repo.isRefreshDue(new Date('2026-12-01'), 15, new Date('2026-12-10'))).toBe(false);
    expect(repo.isRefreshDue(new Date('2026-12-01'), 15, new Date('2026-12-16'))).toBe(true);
  });
});
