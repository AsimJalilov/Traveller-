import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PASSPORT_RULE_DRAFT,
  needsReview,
  parseForm,
  passportRuleInputSchema,
} from '@travelapp/core';
import { isEncrypted } from '@travelapp/core/crypto';
import { createPrismaClient } from '../src/client';
import { passportRuleDrafts } from '../src/fixtures/passport-rules';
import { SCHENGEN_STATES } from '../src/fixtures/insurance-requirements';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/passport';

const hasDb = !!process.env.DATABASE_URL;

describe('passport rule drafts', () => {
  it('Schengen + GB + AE/CN/EC, all hidden drafts with an https source; no TR / GE', () => {
    expect(passportRuleDrafts).toHaveLength(SCHENGEN_STATES.length + 4);
    const codes = passportRuleDrafts.map((r) => r.destinationCode);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).not.toContain('TR');
    expect(codes).not.toContain('GE');
    for (const r of passportRuleDrafts) {
      expect(r.verifiedBy).toBe(PASSPORT_RULE_DRAFT);
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(needsReview(r.lastVerifiedAt)).toBe(true);
    }
    const de = passportRuleDrafts.find((r) => r.destinationCode === 'DE');
    expect(de).toMatchObject({ basis: 'departure', extraMonths: 3, blankPages: 2 });
    expect(passportRuleDrafts.find((r) => r.destinationCode === 'GB')).toMatchObject({
      basis: 'departure',
      extraMonths: 0,
    });
    const ae = passportRuleDrafts.find((r) => r.destinationCode === 'AE');
    expect(ae).toMatchObject({ basis: 'arrival', extraMonths: 6 });
    expect(ae?.reviewNote).toMatch(/confirm/);
  });

  it('admin form: https source, 0–12 months, 0–4 pages', () => {
    const base = {
      passportCountryCode: 'az',
      destinationCode: 'jp',
      basis: 'arrival',
      extraMonths: '6',
      blankPages: '',
      sourceUrl: 'https://www.mofa.go.jp/',
      lastVerifiedAt: '2026-12-20',
      verifiedBy: 'Admin',
    };
    const ok = parseForm(passportRuleInputSchema, base);
    expect(ok).toMatchObject({
      ok: true,
      data: {
        passportCountryCode: 'AZ',
        destinationCode: 'JP',
        blankPages: null,
        reviewNote: null,
      },
    });
    const bad = (patch: Record<string, string>) => {
      const r = parseForm(passportRuleInputSchema, { ...base, ...patch });
      return r.ok ? null : r.errors;
    };
    expect(bad({ sourceUrl: 'http://x.example' })).toHaveProperty('sourceUrl');
    expect(bad({ sourceUrl: '' })).toHaveProperty('sourceUrl');
    expect(bad({ extraMonths: '13' })).toHaveProperty('extraMonths');
    expect(bad({ extraMonths: '-1' })).toHaveProperty('extraMonths');
    expect(bad({ blankPages: '5' })).toHaveProperty('blankPages');
    expect(bad({ basis: 'stay' })).toHaveProperty('basis');
    expect(bad({ reviewNote: 'x'.repeat(501) })).toHaveProperty('reviewNote');
    expect(bad({ extraMonths: '0', blankPages: '4', idCardAccepted: 'on' })).toBeNull();
  });
});

describe.skipIf(!hasDb)('passport repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const userIds: string[] = [];
  const cleanupRules = () =>
    db.passportValidityRule.deleteMany({
      where: { passportCountryCode: 'AZ', destinationCode: 'JP' },
    });

  const newUser = async () => {
    const u = await db.user.create({
      data: { email: `pv-${Date.now()}-${userIds.length}@example.test` },
    });
    userIds.push(u.id);
    return u;
  };
  const save = (userId: string, input: repo.SavePassportInput, now?: Date) =>
    db.$transaction((tx) => repo.savePrimaryPassport(tx, userId, input, now));

  beforeAll(cleanupRules);
  afterAll(async () => {
    await cleanupRules();
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it('stores the expiry encrypted and returns it decrypted (AC1)', async () => {
    const u = await newUser();
    await save(u.id, { countryCode: 'AZ', expiresOn: '2027-08-15' });
    const row = await db.passport.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.expiresOn && isEncrypted(row.expiresOn)).toBe(true);
    expect(row.expiresOn).not.toContain('2027');
    expect(row.expirySetAt).not.toBeNull();
    expect(await repo.getPrimaryPassport(db, u.id)).toMatchObject({
      countryCode: 'AZ',
      expiresOn: '2027-08-15',
      remindExpiry: true,
    });
  });

  it('profile saves update in place and keep the date; country change clears it and the logs (AC2)', async () => {
    const u = await newUser();
    await save(u.id, { countryCode: 'AZ', expiresOn: '2027-12-15' });
    const first = await db.passport.findFirstOrThrow({ where: { userId: u.id } });
    expect(await repo.claimPassportReminder(db, first.id, '9')).toBe(true);
    expect(await repo.claimPassportReminder(db, first.id, '9')).toBe(false);

    // Ordinary save (no expiry field, e.g. PATCH /me with a name only): same row, same date, logs kept.
    await save(u.id, { countryCode: 'AZ' });
    await save(u.id, { countryCode: 'AZ', expiresOn: '2027-12-15', remindExpiry: false });
    const again = await db.passport.findFirstOrThrow({ where: { userId: u.id } });
    expect(again.id).toBe(first.id);
    expect(again.expiresOn).toBe(first.expiresOn);
    expect(again.remindExpiry).toBe(false);
    expect(await db.passportReminderLog.count({ where: { passportId: first.id } })).toBe(1);

    // New date: logs reset.
    await save(u.id, { countryCode: 'AZ', expiresOn: '2028-01-20' });
    expect(await db.passportReminderLog.count({ where: { passportId: first.id } })).toBe(0);
    await repo.claimPassportReminder(db, first.id, '6');

    // Country change: date and logs cleared, still the same row.
    await save(u.id, { countryCode: 'TR', expiresOn: '2028-01-20' });
    const changed = await repo.getPrimaryPassport(db, u.id);
    expect(changed).toMatchObject({ id: first.id, countryCode: 'TR', expiresOn: null });
    expect(changed?.expirySetAt).toBeNull();
    expect(await db.passportReminderLog.count({ where: { passportId: first.id } })).toBe(0);
    expect(await db.passport.count({ where: { userId: u.id } })).toBe(1);

    // Country change together with a new date keeps the new date.
    await save(u.id, { countryCode: 'AZ', expiresOn: '2029-03-01' });
    expect((await repo.getPrimaryPassport(db, u.id))?.expiresOn).toBe('2029-03-01');

    // Clearing stores null.
    await save(u.id, { countryCode: 'AZ', expiresOn: null });
    const cleared = await db.passport.findFirstOrThrow({ where: { userId: u.id } });
    expect(cleared.expiresOn).toBeNull();
  });

  it('creates the row when missing and removes legacy extra rows', async () => {
    const u = await newUser();
    await db.passport.createMany({
      data: [
        { userId: u.id, countryCode: 'AZ', isPrimary: true },
        { userId: u.id, countryCode: 'GE', isPrimary: false },
      ],
    });
    await save(u.id, { countryCode: 'AZ', expiresOn: '2030-01-01' });
    expect(await db.passport.count({ where: { userId: u.id } })).toBe(1);
    const fresh = await newUser();
    await save(fresh.id, { countryCode: 'KZ', expiresOn: null });
    expect(await repo.getPrimaryPassport(db, fresh.id)).toMatchObject({
      countryCode: 'KZ',
      expiresOn: null,
    });
  });

  it('drafts are never exposed; verify publishes; duplicates rejected (AC5, AC13)', async () => {
    const r = await repo.saveRule(db, {
      passportCountryCode: 'AZ',
      destinationCode: 'JP',
      basis: 'arrival',
      extraMonths: 6,
      blankPages: null,
      idCardAccepted: false,
      reviewNote: 'admin only',
      sourceUrl: 'https://www.mofa.go.jp/',
      lastVerifiedAt: new Date('2000-01-01T00:00:00Z'),
      verifiedBy: PASSPORT_RULE_DRAFT,
    });
    expect(await repo.ruleFor(db, 'az', 'jp')).toBeNull();
    expect((await repo.rulesFor(db, 'AZ')).some((x) => x.destinationCode === 'JP')).toBe(false);
    expect(
      (await repo.rulesFor(db, 'AZ', { includeDrafts: true })).some(
        (x) => x.destinationCode === 'JP',
      ),
    ).toBe(true);
    const list = await repo.listRules(db);
    const firstVerified = list.findIndex((x) => x.verifiedBy !== PASSPORT_RULE_DRAFT);
    const lastDraft = list.map((x) => x.verifiedBy).lastIndexOf(PASSPORT_RULE_DRAFT);
    if (firstVerified >= 0) expect(lastDraft).toBeLessThan(firstVerified);

    const admin = await newUser();
    await repo.verifyRule(db, r.id, { name: 'QA Admin', userId: admin.id });
    const pub = await repo.ruleFor(db, 'AZ', 'JP');
    expect(pub).toEqual({
      destinationCode: 'JP',
      basis: 'arrival',
      extraMonths: 6,
      blankPages: null,
      idCardAccepted: false,
      sourceUrl: 'https://www.mofa.go.jp/',
    });
    // Public shape carries no verification data or admin note.
    expect(JSON.stringify(pub)).not.toMatch(/verified|reviewNote|lastVerifiedAt/);
    const stored = await repo.getRule(db, r.id);
    expect(stored).toMatchObject({ verifiedBy: 'QA Admin', verifiedByUserId: admin.id });

    await expect(
      repo.saveRule(db, {
        passportCountryCode: 'AZ',
        destinationCode: 'JP',
        basis: 'departure',
        extraMonths: 3,
        blankPages: 2,
        idCardAccepted: true,
        reviewNote: null,
        sourceUrl: 'https://www.mofa.go.jp/',
        lastVerifiedAt: new Date(),
        verifiedBy: 'QA Admin',
      }),
    ).rejects.toBeInstanceOf(repo.DuplicatePassportRuleError);
    const edited = await repo.saveRule(
      db,
      {
        passportCountryCode: 'AZ',
        destinationCode: 'JP',
        basis: 'departure',
        extraMonths: 3,
        blankPages: 2,
        idCardAccepted: true,
        reviewNote: null,
        sourceUrl: 'https://www.mofa.go.jp/',
        lastVerifiedAt: new Date(),
        verifiedBy: 'QA Admin',
      },
      { id: r.id, verifierUserId: admin.id },
    );
    expect(edited).toMatchObject({ basis: 'departure', idCardAccepted: true });
    const stats = await repo.ruleStats(db);
    expect(stats.total).toBeGreaterThanOrEqual(1);
    await repo.deleteRule(db, r.id);
    expect(await repo.getRule(db, r.id)).toBeNull();
  });

  it('reminder batch: only dated, reminding, live users; cursor pages', async () => {
    const a = await newUser();
    const b = await newUser();
    const off = await newUser();
    const gone = await newUser();
    await save(a.id, { countryCode: 'AZ', expiresOn: '2027-12-15' });
    await save(b.id, { countryCode: 'AZ', expiresOn: '2028-01-01' });
    await save(off.id, { countryCode: 'AZ', expiresOn: '2027-12-15', remindExpiry: false });
    await save(gone.id, { countryCode: 'AZ', expiresOn: '2027-12-15' });
    await db.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    const mine = new Set([a.id, b.id, off.id, gone.id]);
    const seen: string[] = [];
    let cursor: string | null = null;
    for (;;) {
      const batch = await repo.reminderBatch(db, cursor, 2);
      if (!batch.length) break;
      for (const r of batch) {
        if (mine.has(r.userId)) seen.push(r.userId);
        expect(isEncrypted(r.expiresOn)).toBe(true);
      }
      cursor = batch[batch.length - 1]?.id ?? null;
    }
    expect(seen.sort()).toEqual([a.id, b.id].sort());
  });

  it('export has the decrypted date; deletion cascades passport and logs (AC14)', async () => {
    const u = await newUser();
    await save(u.id, { countryCode: 'AZ', expiresOn: '2027-08-15', remindExpiry: false });
    const p = await db.passport.findFirstOrThrow({ where: { userId: u.id } });
    await repo.claimPassportReminder(db, p.id, '3');
    const data = await exportUserData(db, u.id);
    expect(data?.passports).toEqual([
      expect.objectContaining({ countryCode: 'AZ', expiresOn: '2027-08-15', remindExpiry: false }),
    ]);
    expect(JSON.stringify(data?.passports)).not.toContain('v1.');
    await db.user.delete({ where: { id: u.id } });
    expect(await db.passport.count({ where: { id: p.id } })).toBe(0);
    expect(await db.passportReminderLog.count({ where: { passportId: p.id } })).toBe(0);
  });
});
