import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseForm, visaRuleInputSchema, countryGuideInputSchema } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/admin';

// Integration test against the real database (CI provides Postgres). Uses UZ passport rows only and cleans up.
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('admin repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const now = new Date('2026-12-11T12:00:00Z');

  const input = (patch: Record<string, string> = {}) => {
    const r = parseForm(visaRuleInputSchema, {
      passportCountryCode: 'UZ',
      destinationCode: 'GE',
      type: 'visa_free',
      maxStayDays: '30',
      notes: '',
      evisaUrl: '',
      sourceUrl: 'https://mfa.gov.uz',
      lastVerifiedAt: '2026-01-01',
      verifiedBy: 'Integration test',
      ...patch,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.data;
  };

  const cleanup = async () => {
    await db.visaRule.deleteMany({
      where: { passportCountryCode: 'UZ', verifiedBy: { startsWith: 'Integration' } },
    });
    await db.countryGuide.deleteMany({
      where: { countryCode: 'KG', verifiedBy: { startsWith: 'Integration' } },
    });
  };

  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it('creates, rejects duplicates, lists stale first, marks verified and deletes', async () => {
    const rule = await repo.createVisaRule(db, input(), null);
    await expect(repo.createVisaRule(db, input(), null)).rejects.toBeInstanceOf(
      repo.DuplicateRuleError,
    );

    const stale = await repo.listVisaRules(db, { passport: 'UZ', staleOnly: true }, now);
    expect(stale.items.map((r) => r.id)).toContain(rule.id);

    const byName = await repo.listVisaRules(db, { passport: 'UZ', q: 'georg' }, now);
    expect(byName.items.map((r) => r.id)).toContain(rule.id);

    await repo.markVisaRuleVerified(db, rule.id, 'Integration admin', null, now);
    const fresh = await repo.listVisaRules(db, { passport: 'UZ', staleOnly: true }, now);
    expect(fresh.items.map((r) => r.id)).not.toContain(rule.id);

    const updated = await repo.updateVisaRule(
      db,
      rule.id,
      input({ type: 'evisa', maxStayDays: '' }),
      null,
    );
    expect(updated).toMatchObject({ type: 'evisa', maxStayDays: null });

    await repo.deleteVisaRule(db, rule.id);
    expect(await repo.getVisaRule(db, rule.id)).toBeNull();
  });

  it('upserts a country guide with localized tips', async () => {
    const parsed = parseForm(countryGuideInputSchema, {
      countryCode: 'KG',
      currency: 'KGS',
      avgDailyBudget: '25',
      safety: '4',
      language: 'Kyrgyz, Russian',
      plugType: 'C, F',
      tipsAz: 'Bişkekdə marşrutka ucuzdur',
      tipsEn: 'Marshrutkas are cheap in Bishkek',
      tipsRu: '',
      tipsTr: '',
      sourceUrl: 'https://mfa.gov.kg',
      lastVerifiedAt: '2026-12-01',
      verifiedBy: 'Integration test',
    });
    if (!parsed.ok) throw new Error('invalid');
    await repo.upsertCountryGuide(db, parsed.data);
    const guide = await repo.getCountryGuide(db, 'KG');
    expect(guide?.tips).toEqual({
      az: ['Bişkekdə marşrutka ucuzdur'],
      en: ['Marshrutkas are cheap in Bishkek'],
      ru: [],
      tr: [],
    });
  });

  it('computes dashboard stats', async () => {
    const stats = await repo.adminStats(db, now);
    expect(stats.rules).toBeGreaterThanOrEqual(stats.staleRules);
    expect(stats.guides).toBeGreaterThanOrEqual(stats.staleGuides);
  });
});
