import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  INSURANCE_REQUIREMENT_DRAFT,
  insuranceRequirementInputSchema,
  needsReview,
  parseForm,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import {
  SCHENGEN_STATES,
  insuranceRequirementDrafts,
} from '../src/fixtures/insurance-requirements';
import * as repo from '../src/repositories/insurance';

// Integration test against the real database. Uses the US row only and cleans up.
const hasDb = !!process.env.DATABASE_URL;

describe('insurance requirement drafts', () => {
  it('29 Schengen states, all drafts with an https source', () => {
    expect(SCHENGEN_STATES).toHaveLength(29);
    expect(new Set(SCHENGEN_STATES).size).toBe(29);
    for (const r of insuranceRequirementDrafts) {
      expect(r.verifiedBy).toBe(INSURANCE_REQUIREMENT_DRAFT);
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(needsReview(r.lastVerifiedAt)).toBe(true);
      for (const l of ['az', 'en', 'ru', 'tr'] as const) expect(r.text[l]).toContain('{amount}');
    }
  });
});

describe.skipIf(!hasDb)('insurance requirement repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const input = (patch: Record<string, string> = {}) => {
    const r = parseForm(insuranceRequirementInputSchema, {
      destinationCode: 'US',
      required: 'on',
      minMedicalCover: '30000',
      coverCurrency: 'USD',
      appliesTo: 'visa_required',
      textAz: 'Ən azı {amount}.',
      sourceUrl: 'https://travel.state.gov',
      lastVerifiedAt: '2026-12-20',
      verifiedBy: 'Integration test',
      ...patch,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.data;
  };
  const cleanup = () => db.insuranceRequirement.deleteMany({ where: { destinationCode: 'US' } });

  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it('drafts are hidden from users until verified; edits change the stored amount (AC11)', async () => {
    await repo.upsertRequirement(db, input({ verifiedBy: INSURANCE_REQUIREMENT_DRAFT }));
    expect(await repo.publishedRequirement(db, 'us')).toBeNull();
    expect((await repo.getRequirement(db, 'us'))?.minMedicalCover).toBe(30_000);

    await repo.markRequirementVerified(db, 'US', 'Integration admin');
    const shown = await repo.publishedRequirement(db, 'US');
    expect(shown?.verifiedBy).toBe('Integration admin');
    expect(needsReview(shown?.lastVerifiedAt ?? new Date(0))).toBe(false);

    await repo.upsertRequirement(db, input({ minMedicalCover: '50000' }));
    expect((await repo.publishedRequirement(db, 'US'))?.minMedicalCover).toBe(50_000);
    expect((await repo.publishedRequirement(db, 'US'))?.text).toEqual({ az: 'Ən azı {amount}.' });
  });

  it('counts records older than 30 days as stale (admin only)', async () => {
    const before = await repo.requirementStats(db);
    await repo.upsertRequirement(db, input({ lastVerifiedAt: '2026-01-01' }));
    const after = await repo.requirementStats(db);
    expect(after.stale).toBe(before.stale + 1);
    const list = await repo.listRequirements(db);
    expect(list.findIndex((r) => r.destinationCode === 'US')).toBeGreaterThanOrEqual(0);
    await repo.deleteRequirement(db, 'US');
    expect(await repo.getRequirement(db, 'US')).toBeNull();
  });
});
