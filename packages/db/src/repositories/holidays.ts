import {
  HOLIDAY_COUNTRY,
  HOLIDAY_DRAFT_VERIFIER,
  isHolidayKind,
  tryRestSpan,
  validateHolidayPeriod,
  type GuideSourceHostEntry,
  type HolidayIssue,
  type HolidayKind,
  type HolidayPeriodInput,
} from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';
import { HOLIDAY_DRAFT_DATE, holidayDrafts2027 } from '../fixtures/holiday-drafts-2027';
import { sourceHosts } from './visa-guides';

type Db = PrismaClient;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const isoList = (xs: Date[]) => xs.map(iso).sort();

/** What users may see of a published period: no verification fields, no admin note. */
export interface PublicHolidayPeriod {
  id: string;
  countryCode: string;
  year: number;
  kind: HolidayKind;
  lunar: boolean;
  names: { az: string; en: string; ru: string; tr: string };
  holidayDates: string[];
  transferredRestDates: string[];
  workingSaturdays: string[];
  restStart: string;
  restEnd: string;
  status: 'published';
}

const publicSelect = {
  id: true,
  countryCode: true,
  year: true,
  kind: true,
  lunar: true,
  nameAz: true,
  nameEn: true,
  nameRu: true,
  nameTr: true,
  holidayDates: true,
  transferredRestDates: true,
  workingSaturdays: true,
  restStart: true,
  restEnd: true,
} as const;

type PublicRow = {
  id: string;
  countryCode: string;
  year: number;
  kind: HolidayKind;
  lunar: boolean;
  nameAz: string;
  nameEn: string;
  nameRu: string;
  nameTr: string;
  holidayDates: Date[];
  transferredRestDates: Date[];
  workingSaturdays: Date[];
  restStart: Date | null;
  restEnd: Date | null;
};

function toPublic(r: PublicRow): PublicHolidayPeriod | null {
  if (!r.restStart || !r.restEnd) return null;
  return {
    id: r.id,
    countryCode: r.countryCode,
    year: r.year,
    kind: r.kind,
    lunar: r.lunar,
    names: { az: r.nameAz, en: r.nameEn, ru: r.nameRu, tr: r.nameTr },
    holidayDates: isoList(r.holidayDates),
    transferredRestDates: isoList(r.transferredRestDates),
    workingSaturdays: isoList(r.workingSaturdays),
    restStart: iso(r.restStart),
    restEnd: iso(r.restEnd),
    status: 'published',
  };
}

/** Published periods of a country, by first rest day. Drafts never leave this function. */
export async function publishedPeriods(
  db: Db,
  countryCode = HOLIDAY_COUNTRY,
): Promise<PublicHolidayPeriod[]> {
  const rows = await db.holidayPeriod.findMany({
    where: { countryCode, status: 'published', restStart: { not: null } },
    select: publicSelect,
    orderBy: { restStart: 'asc' },
  });
  return rows.map(toPublic).filter((p): p is PublicHolidayPeriod => p !== null);
}

/** One published period, or null (drafts and unknown ids look the same). */
export async function publishedPeriod(db: Db, id: string): Promise<PublicHolidayPeriod | null> {
  const r = await db.holidayPeriod.findFirst({
    where: { id, status: 'published' },
    select: publicSelect,
  });
  return r ? toPublic(r) : null;
}

// ---------------------------------------------------------------------------------------------
// Admin

export function listPeriods(db: Db, year?: number) {
  return db.holidayPeriod.findMany({
    where: year ? { year } : {},
    orderBy: [{ year: 'desc' }, { restStart: 'asc' }, { kind: 'asc' }],
  });
}

export function periodYears(db: Db) {
  return db.holidayPeriod
    .findMany({ select: { year: true }, distinct: ['year'], orderBy: { year: 'desc' } })
    .then((r) => r.map((x) => x.year));
}

export function getPeriod(db: Db, id: string) {
  return db.holidayPeriod.findUnique({ where: { id } });
}

export type AdminHolidayPeriod = NonNullable<Awaited<ReturnType<typeof getPeriod>>>;

async function otherPublished(db: Db, countryCode: string) {
  const rows = await db.holidayPeriod.findMany({
    where: { countryCode, status: 'published', restStart: { not: null } },
    select: { id: true, countryCode: true, restStart: true, restEnd: true },
  });
  return rows.flatMap((r) =>
    r.restStart && r.restEnd
      ? [
          {
            id: r.id,
            countryCode: r.countryCode,
            restStart: iso(r.restStart),
            restEnd: iso(r.restEnd),
          },
        ]
      : [],
  );
}

/** Issues that block publishing this input (same checks as the admin preview). */
export async function periodIssues(
  db: Db,
  input: HolidayPeriodInput,
  id: string | null,
  hosts?: readonly GuideSourceHostEntry[],
): Promise<HolidayIssue[]> {
  return validateHolidayPeriod(
    {
      id,
      countryCode: HOLIDAY_COUNTRY,
      year: input.year,
      names: { az: input.nameAz, en: input.nameEn, ru: input.nameRu, tr: input.nameTr },
      holidayDates: input.holidayDates,
      transferredRestDates: input.transferredRestDates,
      workingSaturdays: input.workingSaturdays,
      sourceUrls: input.sourceUrls,
    },
    hosts ?? (await sourceHosts(db)),
    await otherPublished(db, HOLIDAY_COUNTRY),
  );
}

export const inputOf = (p: AdminHolidayPeriod): HolidayPeriodInput => ({
  kind: p.kind,
  year: p.year,
  lunar: p.lunar,
  nameAz: p.nameAz,
  nameEn: p.nameEn,
  nameRu: p.nameRu,
  nameTr: p.nameTr,
  holidayDates: isoList(p.holidayDates),
  transferredRestDates: isoList(p.transferredRestDates),
  workingSaturdays: isoList(p.workingSaturdays),
  sourceUrls: p.sourceUrls,
  adminNote: p.adminNote ?? '',
});

export interface Verifier {
  userId: string;
  name: string;
}

export type SaveResult =
  | { ok: true; id: string; spanChanged: boolean }
  | { ok: false; issues: HolidayIssue[] }
  | { ok: false; duplicate: true };

const isUnique = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';

/**
 * Saves a period (the stored span is recomputed here, never typed). A published period stays
 * published only when the new input is valid; the edit is then re-verified by the admin, and a
 * moved span sets `spanChangedAt` (reminder users get one "dates changed" message).
 */
export async function savePeriod(
  db: Db,
  input: HolidayPeriodInput,
  o: { id: string | null; verifier: Verifier; now?: Date },
): Promise<SaveResult> {
  const now = o.now ?? new Date();
  const span = tryRestSpan(input);
  const existing = o.id ? await getPeriod(db, o.id) : null;
  if (o.id && !existing) throw new Error('not_found');
  const published = existing?.status === 'published';
  if (published) {
    const issues = await periodIssues(db, input, o.id);
    if (issues.length) return { ok: false, issues };
  }
  const restStart = span ? day(span.start) : null;
  const restEnd = span ? day(span.end) : null;
  const spanChanged =
    !!existing &&
    published &&
    (existing.restStart?.getTime() !== restStart?.getTime() ||
      existing.restEnd?.getTime() !== restEnd?.getTime());
  const data = {
    kind: input.kind,
    year: input.year,
    lunar: input.lunar,
    nameAz: input.nameAz,
    nameEn: input.nameEn,
    nameRu: input.nameRu,
    nameTr: input.nameTr,
    holidayDates: input.holidayDates.map(day),
    transferredRestDates: input.transferredRestDates.map(day),
    workingSaturdays: input.workingSaturdays.map(day),
    sourceUrls: input.sourceUrls.map((u) => u.trim()).filter(Boolean),
    adminNote: input.adminNote || null,
    restStart,
    restEnd,
    ...(published
      ? { verifiedAt: now, verifiedById: o.verifier.userId, verifiedBy: o.verifier.name }
      : {}),
    ...(spanChanged ? { spanChangedAt: now } : {}),
  };
  try {
    const row = o.id
      ? await db.holidayPeriod.update({ where: { id: o.id }, data })
      : await db.holidayPeriod.create({ data: { ...data, countryCode: HOLIDAY_COUNTRY } });
    return { ok: true, id: row.id, spanChanged };
  } catch (e) {
    if (isUnique(e)) return { ok: false, duplicate: true };
    throw e;
  }
}

/** Təsdiqlə + Publish: only a valid period with an allowlisted official source. */
export async function publishPeriod(
  db: Db,
  id: string,
  verifier: Verifier,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; issues: HolidayIssue[] }> {
  const p = await getPeriod(db, id);
  if (!p) throw new Error('not_found');
  const issues = await periodIssues(db, inputOf(p), id);
  if (issues.length) return { ok: false, issues };
  await db.holidayPeriod.update({
    where: { id },
    data: {
      status: 'published',
      verifiedAt: now,
      verifiedById: verifier.userId,
      verifiedBy: verifier.name,
      needsReviewAt: null,
      // A period published again counts from now (late / 6-week rules use this date).
      ...(p.status === 'published' ? {} : { publishedAt: now }),
    },
  });
  return { ok: true };
}

export async function unpublishPeriod(db: Db, id: string) {
  await db.holidayPeriod.update({ where: { id }, data: { status: 'draft' } });
}

export async function deletePeriod(db: Db, id: string) {
  await db.holidayPeriod.deleteMany({ where: { id, status: 'draft' } });
}

/**
 * Dashboard notices: no published period for next year from 1 December, and lunar-kind
 * periods starting within 120 days that are still drafts.
 */
export async function adminNotices(db: Db, now = new Date()) {
  const today = iso(now);
  const year = Number(today.slice(0, 4));
  const nextYearMissing =
    today.slice(5, 7) === '12' &&
    (await db.holidayPeriod.count({
      where: { countryCode: HOLIDAY_COUNTRY, year: year + 1, status: 'published' },
    })) === 0
      ? year + 1
      : null;
  const until = new Date(now.getTime() + 120 * 86_400_000);
  const lunarDrafts = await db.holidayPeriod.findMany({
    where: {
      status: 'draft',
      OR: [{ lunar: true }, { kind: { in: ['ramazan', 'qurban'] } }],
      restStart: { gte: day(today), lte: until },
    },
    select: { id: true, nameAz: true, nameEn: true, nameRu: true, nameTr: true, restStart: true },
    orderBy: { restStart: 'asc' },
  });
  const needsReview = await db.holidayPeriod.count({ where: { needsReviewAt: { not: null } } });
  return { nextYearMissing, lunarDrafts, needsReview };
}

// ---------------------------------------------------------------------------------------------
// Reminder preference

export interface HolidayReminderSettings {
  enabled: boolean;
  /** Empty = every kind. */
  kinds: HolidayKind[];
}

export async function getReminderPref(db: Db, userId: string): Promise<HolidayReminderSettings> {
  const r = await db.holidayReminderPref.findUnique({ where: { userId } });
  return { enabled: r?.enabled ?? false, kinds: r?.kinds ?? [] };
}

export async function setReminderPref(
  db: Db,
  userId: string,
  s: { enabled: boolean; kinds: readonly string[] },
): Promise<HolidayReminderSettings> {
  const kinds = [...new Set(s.kinds.filter(isHolidayKind))];
  const r = await db.holidayReminderPref.upsert({
    where: { userId },
    create: { userId, enabled: s.enabled, kinds },
    update: { enabled: s.enabled, kinds },
  });
  return { enabled: r.enabled, kinds: r.kinds };
}

// ---------------------------------------------------------------------------------------------
// Worker

/** Published periods whose first rest day is within `days` (reminder candidates). */
export async function reminderPeriods(db: Db, now: Date, days = 57) {
  const today = day(iso(now));
  const rows = await db.holidayPeriod.findMany({
    where: {
      status: 'published',
      restStart: { gt: today, lte: new Date(today.getTime() + days * 86_400_000) },
    },
    select: { ...publicSelect, publishedAt: true, spanChangedAt: true },
    orderBy: { restStart: 'asc' },
  });
  return rows.flatMap((r) => {
    const p = toPublic(r);
    return p ? [{ ...p, publishedAt: r.publishedAt, spanChangedAt: r.spanChangedAt }] : [];
  });
}

/** Users with reminders on, in id order (cursor batches). */
export function reminderUsers(db: Db, cursor: string | null, take = 500) {
  return db.holidayReminderPref.findMany({
    where: { enabled: true, ...(cursor ? { userId: { gt: cursor } } : {}) },
    orderBy: { userId: 'asc' },
    take,
    select: {
      userId: true,
      kinds: true,
      user: {
        select: {
          homeAirport: true,
          currency: true,
          passports: { where: { isPrimary: true }, select: { countryCode: true }, take: 1 },
        },
      },
    },
  });
}

export async function reminderLogs(db: Db, periodIds: string[], userIds: string[]) {
  const rows = await db.holidayReminderLog.findMany({
    where: { periodId: { in: periodIds }, userId: { in: userIds } },
  });
  return rows.map((r) => ({
    periodId: r.periodId,
    userId: r.userId,
    step: r.step,
    restStart: iso(r.restStart),
    sentAt: r.sentAt,
  }));
}

/** Writes the log row first; false when the step was already sent (never sent twice). */
export async function claimReminder(
  db: Db,
  i: { periodId: string; userId: string; step: string; restStart: string; now: Date },
): Promise<boolean> {
  try {
    await db.holidayReminderLog.create({
      data: {
        periodId: i.periodId,
        userId: i.userId,
        step: i.step,
        restStart: day(i.restStart),
        sentAt: i.now,
      },
    });
    return true;
  } catch (e) {
    if (isUnique(e)) return false;
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Export + source watcher

export async function exportHolidayReminders(db: Db, userId: string) {
  const [pref, logs] = await Promise.all([
    db.holidayReminderPref.findUnique({ where: { userId } }),
    db.holidayReminderLog.findMany({
      where: { userId },
      orderBy: { sentAt: 'asc' },
      select: { periodId: true, step: true, restStart: true, sentAt: true },
    }),
  ]);
  return {
    enabled: pref?.enabled ?? false,
    kinds: pref?.kinds ?? [],
    updatedAt: pref?.updatedAt ?? null,
    sent: logs.map((l) => ({ ...l, restStart: iso(l.restStart) })),
  };
}

export async function holidaySourceUrls(db: Db): Promise<string[]> {
  const rows = await db.holidayPeriod.findMany({ select: { sourceUrls: true } });
  return [...new Set(rows.flatMap((r) => r.sourceUrls))];
}

/** A watched source changed: flag the periods using it for admins (never changes dates). */
export async function flagPeriods(db: Db, url: string, now = new Date()): Promise<number> {
  const r = await db.holidayPeriod.updateMany({
    where: { sourceUrls: { has: url }, needsReviewAt: null },
    data: { needsReviewAt: now },
  });
  return r.count;
}

// ---------------------------------------------------------------------------------------------
// Seed

/**
 * Writes the agent's 2027 drafts (official sources, `verifiedBy: draft-agent`) when the row does
 * not exist yet. Never publishes, never overwrites a row an admin created or edited.
 */
export async function seedHolidayDrafts(db: Db): Promise<{ created: number; kept: number }> {
  let created = 0;
  let kept = 0;
  for (const d of holidayDrafts2027) {
    if (await db.holidayPeriod.findUnique({ where: { id: d.id }, select: { id: true } })) {
      kept++;
      continue;
    }
    const span = tryRestSpan({
      holidayDates: d.holidayDates,
      transferredRestDates: [],
      workingSaturdays: [],
    });
    try {
      await db.holidayPeriod.create({
        data: {
          id: d.id,
          countryCode: d.countryCode,
          year: d.year,
          kind: d.kind,
          lunar: d.lunar,
          nameAz: d.nameAz,
          nameEn: d.nameEn,
          nameRu: d.nameRu,
          nameTr: d.nameTr,
          holidayDates: d.holidayDates.map(day),
          transferredRestDates: [],
          workingSaturdays: [],
          restStart: span ? day(span.start) : null,
          restEnd: span ? day(span.end) : null,
          sourceUrls: d.sourceUrls,
          status: 'draft',
          verifiedBy: HOLIDAY_DRAFT_VERIFIER,
          verifiedAt: HOLIDAY_DRAFT_DATE,
          adminNote: d.adminNote,
        },
      });
      created++;
    } catch (e) {
      // An admin already entered the same span under another id: keep theirs.
      if (isUnique(e)) kept++;
      else throw e;
    }
  }
  return { created, kept };
}
