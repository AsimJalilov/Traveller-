import {
  staleCutoff,
  type CountryGuideInput,
  type VisaRuleInput,
  type VisaType,
} from '@travelapp/core';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

export const ADMIN_PAGE_SIZE = 25;

export interface VisaRuleFilter {
  passport?: string;
  type?: VisaType;
  staleOnly?: boolean;
  q?: string;
  page?: number;
}

export async function listVisaRules(db: Db, filter: VisaRuleFilter = {}, now = new Date()) {
  const q = filter.q?.trim();
  const where: Prisma.VisaRuleWhereInput = {
    ...(filter.passport ? { passportCountryCode: filter.passport } : {}),
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.staleOnly ? { lastVerifiedAt: { lt: staleCutoff(now) } } : {}),
    ...(q
      ? {
          OR: [
            { destinationCode: { equals: q.toUpperCase() } },
            { destination: { nameEn: { contains: q, mode: 'insensitive' } } },
            { destination: { nameAz: { contains: q, mode: 'insensitive' } } },
            { destination: { nameRu: { contains: q, mode: 'insensitive' } } },
            { destination: { nameTr: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const page = Math.max(1, filter.page ?? 1);
  const [items, total] = await Promise.all([
    db.visaRule.findMany({
      where,
      include: { destination: true, passportCountry: true },
      // Oldest verification first: what needs attention floats to the top.
      orderBy: [{ lastVerifiedAt: 'asc' }, { destinationCode: 'asc' }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
    }),
    db.visaRule.count({ where }),
  ]);
  return { items, total, page, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export function getVisaRule(db: Db, id: string) {
  return db.visaRule.findUnique({ where: { id }, include: { destination: true } });
}

export class DuplicateRuleError extends Error {
  constructor() {
    super('A rule for this passport and destination already exists');
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
  );
}

export async function createVisaRule(db: Db, input: VisaRuleInput, userId: string | null) {
  try {
    return await db.visaRule.create({
      data: { ...input, altEntry: input.altEntry ?? Prisma.DbNull, verifiedByUserId: userId },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new DuplicateRuleError();
    throw error;
  }
}

export async function updateVisaRule(
  db: Db,
  id: string,
  input: VisaRuleInput,
  userId: string | null,
) {
  try {
    return await db.visaRule.update({
      where: { id },
      data: { ...input, altEntry: input.altEntry ?? Prisma.DbNull, verifiedByUserId: userId },
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new DuplicateRuleError();
    throw error;
  }
}

/** "I re-checked the official source and nothing changed." */
export function markVisaRuleVerified(
  db: Db,
  id: string,
  verifiedBy: string,
  userId: string | null,
  now = new Date(),
) {
  return db.visaRule.update({
    where: { id },
    data: { lastVerifiedAt: now, verifiedBy, verifiedByUserId: userId },
  });
}

export function deleteVisaRule(db: Db, id: string) {
  return db.visaRule.delete({ where: { id } });
}

// ---------- Country guides ----------

export function listCountryGuides(db: Db) {
  return db.countryGuide.findMany({
    include: { country: true },
    orderBy: [{ lastVerifiedAt: 'asc' }],
  });
}

export function getCountryGuide(db: Db, countryCode: string) {
  return db.countryGuide.findUnique({ where: { countryCode }, include: { country: true } });
}

function guideData(input: CountryGuideInput) {
  const { tipsAz, tipsEn, tipsRu, tipsTr, ...rest } = input;
  return { ...rest, tips: { az: tipsAz, en: tipsEn, ru: tipsRu, tr: tipsTr } };
}

export function upsertCountryGuide(db: Db, input: CountryGuideInput) {
  const data = guideData(input);
  return db.countryGuide.upsert({
    where: { countryCode: input.countryCode },
    create: data,
    update: data,
  });
}

export function markCountryGuideVerified(
  db: Db,
  countryCode: string,
  verifiedBy: string,
  now = new Date(),
) {
  return db.countryGuide.update({
    where: { countryCode },
    data: { lastVerifiedAt: now, verifiedBy },
  });
}

export function deleteCountryGuide(db: Db, countryCode: string) {
  return db.countryGuide.delete({ where: { countryCode } });
}

// ---------- Dashboard ----------

export async function adminStats(db: Db, now = new Date()) {
  const cutoff = staleCutoff(now);
  const [rules, staleRules, guides, staleGuides, users] = await Promise.all([
    db.visaRule.count(),
    db.visaRule.count({ where: { lastVerifiedAt: { lt: cutoff } } }),
    db.countryGuide.count(),
    db.countryGuide.count({ where: { lastVerifiedAt: { lt: cutoff } } }),
    db.user.count(),
  ]);
  return { rules, staleRules, guides, staleGuides, users };
}

export function listCountries(db: Db) {
  return db.country.findMany({ orderBy: { nameEn: 'asc' } });
}
