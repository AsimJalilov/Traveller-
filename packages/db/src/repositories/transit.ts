import {
  TRANSIT_SEED_VERIFIER,
  canPublishTransitRule,
  isTransitDraftMarker,
  staleCutoff,
  toPublicTransitRule,
  transitValidityOverlaps,
  type GuideSourceHostEntry,
  type PublicTransitRule,
  type TransitPublishProblem,
  type TransitRuleInput,
} from '@travelapp/core';
import { Prisma, type PrismaClient, type TransitRule } from '../generated/prisma/client';

type Db = PrismaClient;

/**
 * Tranzit qaydaları. Users only ever get `publishedTransitRules` (public shape: no verification
 * data, no admin note). Admin saves are drafts ("draft:<name>"); "Təsdiqlə və dərc et" checks the
 * rule and publishes. Nothing here publishes automatically.
 */

export class DuplicateTransitRuleError extends Error {
  constructor() {
    super('A rule with the same passport, place, scenario and overlapping dates exists');
  }
}

export class TransitPublishError extends Error {
  constructor(readonly problems: TransitPublishProblem[]) {
    super(`Transit rule cannot be published: ${problems.map((p) => p.code).join(', ')}`);
  }
}

const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const toDate = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

/** Published rules of one passport (drafts and untyped rows dropped). */
export async function publishedTransitRules(
  db: Db,
  passport: string,
): Promise<PublicTransitRule[]> {
  const rows = await db.transitRule.findMany({
    where: { passportCountryCode: passport, type: { not: null } },
    orderBy: { id: 'asc' },
  });
  return rows.flatMap((r) => {
    const p = toPublicTransitRule(r);
    return p ? [p] : [];
  });
}

export type TransitRuleFilter =
  'all' | 'draft' | 'published' | 'stale' | 'source_changed' | 'source_unreachable' | 'needs_input';

export async function listTransitRules(
  db: Db,
  f: { passport?: string | null; filter?: TransitRuleFilter } = {},
  now = new Date(),
) {
  const where: Prisma.TransitRuleWhereInput = {};
  if (f.passport) where.passportCountryCode = f.passport;
  switch (f.filter) {
    case 'stale':
      where.lastVerifiedAt = { lt: staleCutoff(now) };
      break;
    case 'source_changed':
    case 'source_unreachable':
      where.reviewReason = f.filter;
      break;
    case 'needs_input':
      where.OR = [{ type: null }, { sourceUrl: '' }];
      break;
    default:
  }
  const rows = await db.transitRule.findMany({
    where,
    orderBy: [
      { passportCountryCode: 'asc' },
      { placeKind: 'asc' },
      { countryCode: 'asc' },
      { scenario: 'asc' },
    ],
  });
  if (f.filter === 'draft')
    return rows.filter((r) => isTransitDraftMarker(r.verifiedBy) || !r.type);
  if (f.filter === 'published') return rows.filter((r) => !!toPublicTransitRule(r));
  return rows;
}

export function getTransitRule(db: Db, id: string) {
  return db.transitRule.findUnique({ where: { id } });
}

async function assertUnique(db: Db, input: TransitRuleInput, id: string | null) {
  const same = await db.transitRule.findMany({
    where: {
      passportCountryCode: input.passportCountryCode,
      placeKind: input.placeKind,
      areaCode: input.areaCode,
      countryCode: input.countryCode,
      airportCode: input.airportCode,
      scenario: input.scenario,
      ...(id ? { id: { not: id } } : {}),
    },
    select: { validFrom: true, validUntil: true },
  });
  if (
    same.some((r) =>
      transitValidityOverlaps(
        { validFrom: dayOf(r.validFrom), validUntil: dayOf(r.validUntil) },
        { validFrom: input.validFrom, validUntil: input.validUntil },
      ),
    )
  )
    throw new DuplicateTransitRuleError();
}

const dataOf = (input: TransitRuleInput) => {
  const loc = (v: Record<string, string>) => (Object.values(v).some((x) => x) ? v : undefined);
  return {
    passportCountryCode: input.passportCountryCode,
    placeKind: input.placeKind,
    areaCode: input.areaCode,
    countryCode: input.countryCode,
    airportCode: input.airportCode,
    scenario: input.scenario,
    type: input.type,
    maxHours: input.maxHours,
    conditions: Object.fromEntries(Object.entries(input.conditions).filter(([, v]) => v === true)),
    conditionsText: loc(input.conditionsText) ?? Prisma.DbNull,
    exemptVisas: input.exemptVisas,
    exemptResidence: input.exemptResidence,
    exemptionText: loc(input.exemptionText) ?? Prisma.DbNull,
    etaName: input.etaName,
    applyUrl: input.applyUrl,
    validFrom: toDate(input.validFrom),
    validUntil: toDate(input.validUntil),
    sourceUrl: input.sourceUrl,
    adminNote: input.adminNote,
  };
};

/**
 * "Qaralama kimi saxla": saves the rule as a draft (hidden from users, also when it was
 * published). Any admin save clears the seed fingerprint, so the seed never overwrites it.
 */
export async function saveTransitRuleDraft(
  db: Db,
  input: TransitRuleInput,
  opts: { id: string | null; adminName: string },
  now = new Date(),
): Promise<TransitRule> {
  await assertUnique(db, input, opts.id);
  const data = {
    ...dataOf(input),
    verifiedBy: `draft:${opts.adminName}`.slice(0, 120),
    verifiedByUserId: null,
    seedHash: null,
  };
  if (opts.id) return db.transitRule.update({ where: { id: opts.id }, data });
  return db.transitRule.create({ data: { ...data, lastVerifiedAt: now } });
}

/**
 * "Təsdiqlə və dərc et": the admin checked the official page. Refused with the problem list
 * when a type, an allowed https source or a language is missing.
 */
export async function verifyAndPublish(
  db: Db,
  id: string,
  admin: { name: string; userId: string },
  hosts: readonly GuideSourceHostEntry[],
  now = new Date(),
): Promise<TransitRule> {
  const r = await db.transitRule.findUnique({ where: { id } });
  if (!r) throw new TransitPublishError([{ code: 'missingType' }]);
  const problems = canPublishTransitRule(r, hosts);
  if (problems.length) throw new TransitPublishError(problems);
  return db.transitRule.update({
    where: { id },
    data: {
      lastVerifiedAt: now,
      verifiedBy: admin.name.slice(0, 120) || 'admin',
      verifiedByUserId: admin.userId,
      reviewReason: null,
      reviewSince: null,
      seedHash: null,
    },
  });
}

export function deleteTransitRule(db: Db, id: string) {
  return db.transitRule.deleteMany({ where: { id } });
}

/** Copies a rule to other passports as drafts; existing keys are skipped. */
export async function duplicateForPassports(
  db: Db,
  id: string,
  codes: readonly string[],
  adminName: string,
  now = new Date(),
) {
  const r = await db.transitRule.findUnique({ where: { id } });
  if (!r) return 0;
  let created = 0;
  for (const code of new Set(codes)) {
    if (code === r.passportCountryCode || !/^[A-Z]{2}$/.test(code)) continue;
    if (!(await db.country.findUnique({ where: { code } }))) continue;
    const clash = await db.transitRule.findFirst({
      where: {
        passportCountryCode: code,
        placeKind: r.placeKind,
        areaCode: r.areaCode,
        countryCode: r.countryCode,
        airportCode: r.airportCode,
        scenario: r.scenario,
        validFrom: r.validFrom,
      },
    });
    if (clash) continue;
    const { conditions, conditionsText, exemptionText } = r;
    await db.transitRule.create({
      data: {
        placeKind: r.placeKind,
        areaCode: r.areaCode,
        countryCode: r.countryCode,
        airportCode: r.airportCode,
        scenario: r.scenario,
        type: r.type,
        maxHours: r.maxHours,
        exemptVisas: r.exemptVisas,
        exemptResidence: r.exemptResidence,
        etaName: r.etaName,
        applyUrl: r.applyUrl,
        validFrom: r.validFrom,
        validUntil: r.validUntil,
        sourceUrl: r.sourceUrl,
        adminNote: r.adminNote,
        conditions: conditions as Prisma.InputJsonValue,
        conditionsText:
          conditionsText === null ? Prisma.DbNull : (conditionsText as Prisma.InputJsonValue),
        exemptionText:
          exemptionText === null ? Prisma.DbNull : (exemptionText as Prisma.InputJsonValue),
        passportCountryCode: code,
        verifiedBy: `draft:${adminName}`.slice(0, 120),
        lastVerifiedAt: now,
        seedHash: null,
      },
    });
    created++;
  }
  return created;
}

/** Distinct official sources of published rules (for the 7-day source watcher). */
export async function transitRuleSources(db: Db): Promise<string[]> {
  const rows = await db.transitRule.findMany({
    where: { type: { not: null }, sourceUrl: { not: '' } },
    select: { sourceUrl: true, verifiedBy: true },
  });
  return [
    ...new Set(rows.filter((r) => !isTransitDraftMarker(r.verifiedBy)).map((r) => r.sourceUrl)),
  ];
}

/** Watcher: flags (never edits or unpublishes) the rules that cite a changed / unreachable page. */
export async function flagTransitSource(
  db: Db,
  url: string,
  reason: 'source_changed' | 'source_unreachable',
  now = new Date(),
) {
  return db.transitRule.updateMany({
    where: {
      sourceUrl: url,
      // `source_changed` wins over `source_unreachable`; an existing flag keeps its date.
      OR:
        reason === 'source_changed'
          ? [{ reviewReason: null }, { reviewReason: { not: 'source_changed' } }]
          : [{ reviewReason: null }, { reviewReason: 'stale' }],
    },
    data: { reviewReason: reason, reviewSince: now },
  });
}

/** Admin dashboard: drafts, rules not checked for 30 days and source flags. */
export async function transitRuleStats(db: Db, now = new Date()) {
  const rows = await db.transitRule.findMany({
    select: {
      verifiedBy: true,
      type: true,
      lastVerifiedAt: true,
      reviewReason: true,
      sourceUrl: true,
      passportCountryCode: true,
    },
  });
  const cutoff = staleCutoff(now);
  const published = rows.filter(
    (r) => !!r.type && !isTransitDraftMarker(r.verifiedBy) && r.sourceUrl,
  );
  const perPassport: Record<string, number> = {};
  for (const r of published)
    perPassport[r.passportCountryCode] = (perPassport[r.passportCountryCode] ?? 0) + 1;
  return {
    total: rows.length,
    drafts: rows.length - published.length,
    published: published.length,
    stale: published.filter((r) => r.lastVerifiedAt < cutoff).length,
    sourceFlags: rows.filter(
      (r) => r.reviewReason === 'source_changed' || r.reviewReason === 'source_unreachable',
    ).length,
    perPassport,
  };
}

/** Rules of one airport (airport editor "Tranzit qaydaları" section): airport, its country, area. */
export function rulesForAirport(db: Db, airport: string, country: string) {
  return db.transitRule.findMany({
    where: { OR: [{ airportCode: airport }, { placeKind: 'country', countryCode: country }] },
    orderBy: [{ passportCountryCode: 'asc' }, { scenario: 'asc' }],
  });
}

export const isSeedDraft = (r: Pick<TransitRule, 'verifiedBy'>) =>
  r.verifiedBy === TRANSIT_SEED_VERIFIER;
