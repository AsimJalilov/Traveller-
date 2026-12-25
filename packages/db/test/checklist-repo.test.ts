import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ChecklistInput } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/checklists';

const hasDb = !!process.env.DATABASE_URL;

// KZ → DE has no seeded checklist, so the test owns it.
const input = (items: ChecklistInput['items']): ChecklistInput => ({
  passportCountryCode: 'KZ',
  destinationCode: 'DE',
  groupCode: null,
  visaKind: 'tourist',
  intro: { az: 'Giriş' },
  sourceUrl: 'https://example.gov/visa',
  appointmentUrl: null,
  appointmentProvider: null,
  waitlistInfo: null,
  lastVerifiedAt: new Date('2026-01-01T00:00:00Z'),
  verifiedBy: 'test',
  items,
});
const item = (az: string, id?: string, required = true) => ({
  id,
  label: { az },
  description: null,
  required,
});

async function load(db: ReturnType<typeof createPrismaClient>) {
  const c = await repo.getChecklist(db, 'KZ', 'DE');
  if (!c) throw new Error('checklist missing');
  return c;
}
const at = <T>(arr: T[], i: number): T => {
  const v = arr[i];
  if (v === undefined) throw new Error(`no index ${i}`);
  return v;
};

describe.skipIf(!hasDb)('checklist repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let userId = '';
  let checklistId = '';

  beforeAll(async () => {
    await db.visaChecklist.deleteMany({
      where: { passportCountryCode: 'KZ', destinationCode: 'DE' },
    });
    userId = (await db.user.create({ data: { email: `cl-${Date.now()}@example.test` } })).id;
  });
  afterAll(async () => {
    await db.visaChecklist.deleteMany({
      where: { passportCountryCode: 'KZ', destinationCode: 'DE' },
    });
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('creates a checklist with ordered items and rejects duplicates', async () => {
    const c = await repo.saveChecklist(
      db,
      input([item('A'), item('B'), item('C', undefined, false)]),
    );
    checklistId = c.id;
    const loaded = await repo.getChecklist(db, 'KZ', 'DE');
    expect(loaded?.items.map((i) => (i.label as { az: string }).az)).toEqual(['A', 'B', 'C']);
    expect(loaded?.waitlistInfo).toBeNull();
    await expect(repo.saveChecklist(db, input([item('X')]))).rejects.toBeInstanceOf(
      repo.DuplicateChecklistError,
    );
  });

  it('keeps ticks for items that survive an edit and drops removed ones', async () => {
    const before = (await load(db)).items.map((i) => i.id);
    const [a, b, c] = [at(before, 0), at(before, 1), at(before, 2)];
    expect(await repo.setItemChecked(db, userId, a, true)).toBe(true);
    await repo.setItemChecked(db, userId, a, true); // idempotent
    await repo.setItemChecked(db, userId, b, true);
    expect(await repo.setItemChecked(db, userId, 'nope', true)).toBe(false);

    // Reorder: C first, reword A, drop B, add D
    await repo.saveChecklist(
      db,
      input([item('C', c, false), item('A2', a), item('D')]),
      checklistId,
    );
    const after = (await load(db)).items;
    expect(after.map((i) => (i.label as { az: string }).az)).toEqual(['C', 'A2', 'D']);
    expect(at(after, 1).id).toBe(a);
    expect(await repo.checkedItemIds(db, userId, checklistId)).toEqual([a]);

    await repo.setItemChecked(db, userId, a, false);
    expect(await repo.checkedItemIds(db, userId)).toEqual([]);
  });

  it('marks verified and deletes with items and progress', async () => {
    const now = new Date('2026-02-02T00:00:00Z');
    await repo.markChecklistVerified(db, checklistId, 'Admin', now);
    expect((await repo.getChecklistById(db, checklistId))?.lastVerifiedAt).toEqual(now);
    const first = at((await load(db)).items, 0).id;
    await repo.setItemChecked(db, userId, first, true);
    await repo.deleteChecklist(db, checklistId);
    expect(await db.checklistItem.count({ where: { checklistId } })).toBe(0);
    expect(await db.checklistProgress.count({ where: { userId } })).toBe(0);
  });

  it('stores visa kind tourist by default and supports shared group lists', async () => {
    const plain = await db.visaChecklist.create({
      data: {
        passportCountryCode: 'KZ',
        destinationCode: 'DE',
        sourceUrl: 'https://example.gov/visa',
        lastVerifiedAt: new Date('2026-01-01T00:00:00Z'),
        verifiedBy: 'test',
      },
    });
    expect(plain.visaKind).toBe('tourist');
    await db.visaChecklist.delete({ where: { id: plain.id } });

    await db.countryGroup.upsert({
      where: { code: 'SCHENGEN' },
      create: {
        code: 'SCHENGEN',
        name: { en: 'Schengen area' },
        sourceUrl: 'https://home-affairs.ec.europa.eu/',
        lastVerifiedAt: new Date(),
        verifiedBy: 'seed-draft',
      },
      update: {},
    });
    const shared = await repo.saveChecklist(db, {
      ...input([item('Shared A')]),
      destinationCode: null,
      groupCode: 'SCHENGEN',
    });
    try {
      const g = await repo.getGroupChecklist(db, 'KZ', 'SCHENGEN');
      expect(g?.items.map((i) => (i.label as { az: string }).az)).toEqual(['Shared A']);
      // Group lists are not listed as destinations.
      const listed = await repo.listChecklistsForPassport(db, 'KZ');
      expect(listed.some((c) => c.id === shared.id)).toBe(false);
    } finally {
      await db.visaChecklist.delete({ where: { id: shared.id } });
    }
  });
});
