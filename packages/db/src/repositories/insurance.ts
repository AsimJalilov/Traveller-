import {
  INSURANCE_REQUIREMENT_DRAFT,
  staleCutoff,
  type InsuranceRequirementInput,
} from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

/** Admin list: drafts and oldest checks first. */
export function listRequirements(db: Db) {
  return db.insuranceRequirement.findMany({
    orderBy: [{ lastVerifiedAt: 'asc' }, { destinationCode: 'asc' }],
  });
}

export function getRequirement(db: Db, destinationCode: string) {
  return db.insuranceRequirement.findUnique({
    where: { destinationCode: destinationCode.toUpperCase() },
  });
}

/** What users may see: never a seed draft. */
export function publishedRequirement(db: Db, destinationCode: string) {
  return db.insuranceRequirement.findFirst({
    where: {
      destinationCode: destinationCode.toUpperCase(),
      verifiedBy: { not: INSURANCE_REQUIREMENT_DRAFT },
    },
  });
}

export function upsertRequirement(db: Db, input: InsuranceRequirementInput) {
  const { destinationCode, ...data } = input;
  return db.insuranceRequirement.upsert({
    where: { destinationCode },
    create: input,
    update: data,
  });
}

export function markRequirementVerified(
  db: Db,
  destinationCode: string,
  verifiedBy: string,
  now = new Date(),
) {
  return db.insuranceRequirement.update({
    where: { destinationCode },
    data: { lastVerifiedAt: now, verifiedBy },
  });
}

export function deleteRequirement(db: Db, destinationCode: string) {
  return db.insuranceRequirement.deleteMany({ where: { destinationCode } });
}

/** Rows needing review: older than 30 days (drafts included, their date is in the past). */
export async function requirementStats(db: Db, now = new Date()) {
  const [total, stale, drafts] = await Promise.all([
    db.insuranceRequirement.count(),
    db.insuranceRequirement.count({ where: { lastVerifiedAt: { lt: staleCutoff(now) } } }),
    db.insuranceRequirement.count({ where: { verifiedBy: INSURANCE_REQUIREMENT_DRAFT } }),
  ]);
  return { total, stale, drafts };
}
