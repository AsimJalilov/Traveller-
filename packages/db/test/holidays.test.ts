import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOLIDAY_DRAFT_VERIFIER, restSpan, type HolidayPeriodInput } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import { holidayDrafts2027 } from '../src/fixtures/holiday-drafts-2027';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/holidays';

const hasDb = !!process.env.DATABASE_URL;

describe('2027 holiday drafts (official sources only)', () => {
  it('every draft has an official https source, valid dates and is never published', () => {
    for (const d of holidayDrafts2027) {
      expect(d.sourceUrls.length).toBeGreaterThan(0);
      for (const u of d.sourceUrls) expect(u).toMatch(/^https:\/\/(president\.az|nk\.gov\.az)\//);
      expect(() =>
        restSpan({ holidayDates: d.holidayDates, transferredRestDates: [], workingSaturdays: [] }),
      ).not.toThrow();
      expect(d.adminNote).toMatch(/draft-agent/);
      expect(d.nameAz && d.nameEn && d.nameRu && d.nameTr).toBeTruthy();
    }
    // Lunar dates come from Cabinet decision No. 418 (16 Dec 2026), never computed.
    const by = (id: string) => holidayDrafts2027.find((d) => d.id === id);
    expect(by('holiday-2027-novruz')?.holidayDates).toEqual([
      '2027-03-20',
      '2027-03-21',
      '2027-03-22',
      '2027-03-23',
      '2027-03-24',
    ]);
    expect(by('holiday-2027-ramazan')?.holidayDates).toContain('2027-03-09');
    expect(by('holiday-2027-qurban')?.holidayDates).toEqual(['2027-05-16', '2027-05-17']);
    expect(by('holiday-2027-ramazan')?.sourceUrls[0]).toContain('nk.gov.az/az/senedler/qerarlar');
  });
});

// Test data: made-up dates in 2091 (not real holidays). 2091-03-08 is a Thursday.
const YEAR = 2091;
const input = (over: Partial<HolidayPeriodInput> = {}): HolidayPeriodInput => ({
  kind: 'novruz',
  year: YEAR,
  lunar: false,
  nameAz: 'Test bayramı',
  nameEn: 'Test holiday',
  nameRu: 'Тест',
  nameTr: 'Test bayramı',
  holidayDates: ['2091-03-08', '2091-03-09'],
  transferredRestDates: [],
  workingSaturdays: [],
  sourceUrls: ['https://www.gov.uk/test-holiday-source'],
  adminNote: '',
  ...over,
});

describe.skipIf(!hasDb)('holiday repository', () => {
  const db = createPrismaClient();
  const userIds: string[] = [];
  let verifier: repo.Verifier;
  const cleanup = () => db.holidayPeriod.deleteMany({ where: { year: YEAR } });

  beforeAll(async () => {
    await cleanup();
    const u = await db.user.create({ data: { email: `holiday-admin-${Date.now()}@test.local` } });
    userIds.push(u.id);
    verifier = { userId: u.id, name: 'Test admin' };
  });
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it('a draft is hidden; publishing needs a valid source; users see no verification fields (AC3, AC4)', async () => {
    const saved = await repo.savePeriod(db, input({ sourceUrls: ['https://news.example.com/x'] }), {
      id: null,
      verifier,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const row = await repo.getPeriod(db, saved.id);
    // Stored span is the computed one: Thu → Sun.
    expect(row?.restStart?.toISOString().slice(0, 10)).toBe('2091-03-08');
    expect(row?.restEnd?.toISOString().slice(0, 10)).toBe('2091-03-11');
    expect(await repo.publishedPeriod(db, saved.id)).toBeNull();
    expect((await repo.publishedPeriods(db)).some((p) => p.id === saved.id)).toBe(false);

    const refused = await repo.publishPeriod(db, saved.id, verifier);
    expect(refused).toEqual({ ok: false, issues: [{ code: 'source_not_allowed' }] });

    await repo.savePeriod(db, input(), { id: saved.id, verifier });
    expect(await repo.publishPeriod(db, saved.id, verifier)).toEqual({ ok: true });
    const pub = await repo.getPeriod(db, saved.id);
    expect(pub?.verifiedById).toBe(verifier.userId);
    expect(pub?.verifiedAt).toBeInstanceOf(Date);
    expect(pub?.publishedAt).toBeInstanceOf(Date);
    const shown = await repo.publishedPeriod(db, saved.id);
    expect(shown).toMatchObject({ restStart: '2091-03-08', restEnd: '2091-03-11' });
    expect(Object.keys(shown ?? {})).not.toContain('verifiedAt');
    expect(Object.keys(shown ?? {})).not.toContain('adminNote');

    // Editing the span of a published period sets spanChangedAt; an overlap is refused.
    const edit = await repo.savePeriod(db, input({ transferredRestDates: ['2091-03-12'] }), {
      id: saved.id,
      verifier,
    });
    expect(edit).toMatchObject({ ok: true, spanChanged: true });
    expect((await repo.getPeriod(db, saved.id))?.spanChangedAt).toBeInstanceOf(Date);

    const other = await repo.savePeriod(
      db,
      input({ kind: 'other', holidayDates: ['2091-03-12'] }),
      {
        id: null,
        verifier,
      },
    );
    if (!other.ok) throw new Error('save failed');
    expect(await repo.publishPeriod(db, other.id, verifier)).toEqual({
      ok: false,
      issues: [{ code: 'overlap' }],
    });

    await repo.unpublishPeriod(db, saved.id);
    expect(await repo.publishedPeriod(db, saved.id)).toBeNull();
  });

  it('a gap is saved as a draft without a span', async () => {
    const r = await repo.savePeriod(
      db,
      input({ kind: 'qurban', holidayDates: ['2091-03-08', '2091-03-13'] }),
      {
        id: null,
        verifier,
      },
    );
    if (!r.ok) throw new Error('save failed');
    const row = await repo.getPeriod(db, r.id);
    expect(row?.restStart).toBeNull();
    expect(await repo.publishPeriod(db, r.id, verifier)).toEqual({
      ok: false,
      issues: [{ code: 'span_gap', date: '2091-03-09' }],
    });
  });

  it('reminder pref: off by default, kinds filtered, log claims once, export + deletion (AC13, AC17)', async () => {
    const u = await db.user.create({ data: { email: `holiday-user-${Date.now()}@test.local` } });
    userIds.push(u.id);
    expect(await repo.getReminderPref(db, u.id)).toEqual({ enabled: false, kinds: [] });
    expect(
      await repo.setReminderPref(db, u.id, {
        enabled: true,
        kinds: ['ramazan', 'bogus', 'ramazan'],
      }),
    ).toEqual({ enabled: true, kinds: ['ramazan'] });

    const p = await repo.savePeriod(db, input({ kind: 'victory', holidayDates: ['2091-11-08'] }), {
      id: null,
      verifier,
    });
    if (!p.ok) throw new Error('save failed');
    const claim = {
      periodId: p.id,
      userId: u.id,
      step: '8',
      restStart: '2091-11-08',
      now: new Date(),
    };
    expect(await repo.claimReminder(db, claim)).toBe(true);
    expect(await repo.claimReminder(db, claim)).toBe(false);

    const data = await exportUserData(db, u.id);
    expect(data?.holidayReminders).toMatchObject({
      enabled: true,
      kinds: ['ramazan'],
      sent: [{ periodId: p.id, step: '8', restStart: '2091-11-08' }],
    });

    await db.user.delete({ where: { id: u.id } });
    expect(await db.holidayReminderPref.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.holidayReminderLog.count({ where: { userId: u.id } })).toBe(0);
  });

  it('seedHolidayDrafts creates hidden drafts once and keeps admin edits', async () => {
    const before = await db.holidayPeriod.findMany({
      where: { id: { in: holidayDrafts2027.map((d) => d.id) } },
    });
    const r = await repo.seedHolidayDrafts(db);
    expect(r.created + r.kept).toBe(holidayDrafts2027.length);
    const rows = await db.holidayPeriod.findMany({
      where: { id: { in: holidayDrafts2027.map((d) => d.id) } },
    });
    for (const row of rows) {
      const old = before.find((b) => b.id === row.id);
      if (old) expect(row.updatedAt).toEqual(old.updatedAt);
      else {
        expect(row.status).toBe('draft');
        expect(row.verifiedBy).toBe(HOLIDAY_DRAFT_VERIFIER);
      }
    }
    expect((await repo.seedHolidayDrafts(db)).created).toBe(0);
  });
});
