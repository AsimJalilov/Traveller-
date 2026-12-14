import {
  planVisaRefresh,
  sourceLooksBroken,
  type SourceRule,
  type VisaRuleSource,
} from '@travelapp/core';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

export interface RefreshSummary {
  runId: string;
  passportCountryCode: string;
  status: 'ok' | 'failed';
  error: string | null;
  updated: number;
  confirmed: number;
  added: number;
  conflicts: number;
  missing: number;
}

/** "Auto: evisas 2026-12-14" — rules with this prefix are maintained by the job. */
export function autoVerifier(sourceName: string, now: Date): string {
  return `Auto: ${sourceName} ${now.toISOString().slice(0, 10)}`;
}

/** Passports we hold rules for (the refresh runs once per passport). */
export async function refreshPassports(db: Db): Promise<string[]> {
  const rows = await db.visaRule.findMany({
    distinct: ['passportCountryCode'],
    select: { passportCountryCode: true },
  });
  return rows.map((r) => r.passportCountryCode).sort();
}

export async function lastRunAt(db: Db, passportCountryCode: string): Promise<Date | null> {
  const run = await db.visaRefreshRun.findFirst({
    where: { passportCountryCode },
    orderBy: { startedAt: 'desc' },
    select: { startedAt: true },
  });
  return run?.startedAt ?? null;
}

export function isRefreshDue(last: Date | null, intervalDays: number, now = new Date()): boolean {
  return !last || now.getTime() - last.getTime() >= intervalDays * 86_400_000;
}

/** Adds a review item unless the same open item already exists (then its details are updated). */
async function openItem(
  db: Db,
  runId: string,
  passportCountryCode: string,
  destinationCode: string | null,
  kind: 'missing' | 'conflict' | 'source_failed',
  details: Prisma.InputJsonValue | null,
) {
  const existing = await db.visaReviewItem.findFirst({
    where: { passportCountryCode, destinationCode, kind, resolvedAt: null },
    select: { id: true },
  });
  const data = { runId, details: details ?? Prisma.DbNull };
  if (existing) await db.visaReviewItem.update({ where: { id: existing.id }, data });
  else
    await db.visaReviewItem.create({
      data: { ...data, passportCountryCode, destinationCode, kind },
    });
}

/**
 * Reads the source for one passport and applies it: rules maintained by the job are updated,
 * rules a person entered are never changed (differences become review items), destinations
 * the source drops become review items for manual entry.
 */
export async function runVisaRefresh(
  db: Db,
  source: VisaRuleSource,
  passportCountryCode: string,
  now = new Date(),
): Promise<RefreshSummary> {
  const run = await db.visaRefreshRun.create({
    data: { passportCountryCode, source: source.name, status: 'ok', startedAt: now },
  });
  const fail = async (error: string): Promise<RefreshSummary> => {
    await db.visaRefreshRun.update({
      where: { id: run.id },
      data: { status: 'failed', error, finishedAt: new Date() },
    });
    await openItem(db, run.id, passportCountryCode, null, 'source_failed', { error });
    return {
      runId: run.id,
      passportCountryCode,
      status: 'failed',
      error,
      updated: 0,
      confirmed: 0,
      added: 0,
      conflicts: 0,
      missing: 0,
    };
  };

  const stored = await db.visaRule.findMany({
    where: { passportCountryCode },
    select: {
      id: true,
      destinationCode: true,
      type: true,
      maxStayDays: true,
      evisaUrl: true,
      verifiedBy: true,
    },
  });
  const countries = await db.country.findMany({ select: { code: true }, orderBy: { code: 'asc' } });
  let rules: SourceRule[];
  try {
    rules = await source.fetchRules(
      passportCountryCode,
      countries.map((c) => c.code),
    );
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }

  if (sourceLooksBroken(stored.length, rules.length))
    return fail(`source listed only ${rules.length} of ${stored.length} destinations`);

  const plan = planVisaRefresh(stored, rules);
  const verifiedBy = autoVerifier(source.name, now);
  const sourceUrl = source.sourceUrl(passportCountryCode) ?? 'https://evisas.io/visa-requirements';
  const idOf = new Map(stored.map((r) => [r.destinationCode, r.id]));

  for (const u of plan.updates) {
    const id = idOf.get(u.destinationCode);
    if (!id) continue;
    await db.visaRule.update({
      where: { id },
      data: {
        type: u.after.type,
        maxStayDays: u.after.maxStayDays,
        evisaUrl: u.after.evisaUrl ?? (u.after.type === u.before.type ? u.before.evisaUrl : null),
        sourceUrl,
        lastVerifiedAt: now,
        verifiedBy,
        verifiedByUserId: null,
      },
    });
  }
  if (plan.confirmed.length > 0)
    await db.visaRule.updateMany({
      where: { passportCountryCode, destinationCode: { in: plan.confirmed } },
      data: { lastVerifiedAt: now, verifiedBy, sourceUrl },
    });

  // New destinations only when we know the country (names, slug, flag).
  const known = new Set(
    (
      await db.country.findMany({
        where: { code: { in: plan.added.map((a) => a.destinationCode) } },
        select: { code: true },
      })
    ).map((c) => c.code),
  );
  const added = plan.added.filter(
    (a) => known.has(a.destinationCode) && a.destinationCode !== passportCountryCode,
  );
  for (const a of added) {
    await db.visaRule.create({
      data: {
        passportCountryCode,
        destinationCode: a.destinationCode,
        type: a.type,
        maxStayDays: a.maxStayDays,
        evisaUrl: a.evisaUrl,
        sourceUrl,
        lastVerifiedAt: now,
        verifiedBy,
      },
    });
  }

  for (const c of plan.conflicts) {
    await openItem(db, run.id, passportCountryCode, c.destinationCode, 'conflict', {
      stored: { type: c.stored.type, maxStayDays: c.stored.maxStayDays },
      source: { type: c.source.type, maxStayDays: c.source.maxStayDays },
    });
  }
  for (const code of plan.missing) {
    await openItem(db, run.id, passportCountryCode, code, 'missing', null);
  }

  // Items that no longer apply (the source lists it again / now agrees) close themselves.
  const listed = rules.map((r) => r.destinationCode);
  await db.visaReviewItem.updateMany({
    where: {
      passportCountryCode,
      kind: 'missing',
      resolvedAt: null,
      destinationCode: { in: listed },
    },
    data: { resolvedAt: now, resolvedBy: verifiedBy },
  });
  await db.visaReviewItem.updateMany({
    where: {
      passportCountryCode,
      kind: 'conflict',
      resolvedAt: null,
      destinationCode: { notIn: plan.conflicts.map((c) => c.destinationCode) },
    },
    data: { resolvedAt: now, resolvedBy: verifiedBy },
  });
  await db.visaReviewItem.updateMany({
    where: { passportCountryCode, kind: 'source_failed', resolvedAt: null },
    data: { resolvedAt: now, resolvedBy: verifiedBy },
  });

  const summary = {
    updated: plan.updates.length,
    confirmed: plan.confirmed.length,
    added: added.length,
    conflicts: plan.conflicts.length,
    missing: plan.missing.length,
  };
  await db.visaRefreshRun.update({
    where: { id: run.id },
    data: { ...summary, finishedAt: new Date() },
  });
  return { runId: run.id, passportCountryCode, status: 'ok', error: null, ...summary };
}

/** Finished runs that need an admin's attention and have not been announced yet. */
export async function runsToAnnounce(db: Db) {
  return db.visaRefreshRun.findMany({
    where: {
      adminNotifiedAt: null,
      finishedAt: { not: null },
      OR: [{ status: 'failed' }, { conflicts: { gt: 0 } }, { missing: { gt: 0 } }],
    },
    orderBy: { startedAt: 'asc' },
  });
}

export async function markAnnounced(db: Db, runIds: string[], now = new Date()) {
  if (runIds.length === 0) return;
  await db.visaRefreshRun.updateMany({
    where: { id: { in: runIds } },
    data: { adminNotifiedAt: now },
  });
}

/** Admins to notify: users with the ADMIN role who still have an account. */
export async function adminUserIds(db: Db): Promise<string[]> {
  const rows = await db.user.findMany({
    where: { role: 'ADMIN', deletedAt: null },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export async function openReviewItems(db: Db) {
  return db.visaReviewItem.findMany({
    where: { resolvedAt: null },
    orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }],
  });
}

export async function countOpenReviewItems(db: Db): Promise<number> {
  return db.visaReviewItem.count({ where: { resolvedAt: null } });
}

export async function resolveReviewItem(db: Db, id: string, resolvedBy: string, now = new Date()) {
  await db.visaReviewItem.updateMany({
    where: { id, resolvedAt: null },
    data: { resolvedAt: now, resolvedBy },
  });
}

export async function recentRuns(db: Db, take = 5) {
  return db.visaRefreshRun.findMany({ orderBy: { startedAt: 'desc' }, take });
}

/** An admin saved a rule for this destination by hand: its open items are done. */
export async function resolveForDestination(
  db: Db,
  passportCountryCode: string,
  destinationCode: string,
  resolvedBy: string,
  now = new Date(),
) {
  await db.visaReviewItem.updateMany({
    where: { passportCountryCode, destinationCode, resolvedAt: null },
    data: { resolvedAt: now, resolvedBy },
  });
}
