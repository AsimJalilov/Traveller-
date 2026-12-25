import {
  MAX_ACTIVE_VISA_APPLICATIONS,
  applyApplicationUpdate,
  type ApplicationCreateInput,
  type ApplicationUpdateInput,
} from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

export class ApplicationLimitError extends Error {
  constructor(readonly limit = MAX_ACTIVE_VISA_APPLICATIONS) {
    super(`At most ${limit} active visa applications`);
  }
}

/** Only these columns are ever stored or returned (no references, numbers or documents). */
const fields = {
  id: true,
  passportCountryCode: true,
  destinationCode: true,
  visaKind: true,
  tripId: true,
  documentsReadyAt: true,
  appointmentBookedAt: true,
  appointmentDate: true,
  appliedAt: true,
  decision: true,
  decisionAt: true,
  remindAppointment: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function listApplications(db: Db, userId: string) {
  return db.visaApplication.findMany({
    where: { userId },
    select: fields,
    orderBy: [{ decision: 'asc' }, { createdAt: 'desc' }],
  });
}

export type VisaApplicationRecord = Awaited<ReturnType<typeof listApplications>>[number];

export function getApplication(db: Db, userId: string, id: string) {
  return db.visaApplication.findFirst({ where: { id, userId }, select: fields });
}

/** The user's active application for one destination + kind (the visa page tracker card). */
export function activeApplicationFor(
  db: Db,
  userId: string,
  destinationCode: string,
  visaKind = 'tourist',
) {
  return db.visaApplication.findFirst({
    where: { userId, destinationCode, visaKind, decision: 'pending' },
    select: fields,
    orderBy: { createdAt: 'desc' },
  });
}

export function countActive(db: Db, userId: string) {
  return db.visaApplication.count({ where: { userId, decision: 'pending' } });
}

/**
 * Starts tracking an application. The same destination + kind is not tracked twice while
 * active (the existing one is returned). 10 active applications at most, for every plan.
 */
export async function createApplication(
  db: Db,
  userId: string,
  passportCountryCode: string,
  input: ApplicationCreateInput,
  limit = MAX_ACTIVE_VISA_APPLICATIONS,
) {
  return db.$transaction(
    async (tx) => {
      const existing = await tx.visaApplication.findFirst({
        where: {
          userId,
          destinationCode: input.destinationCode,
          visaKind: input.visaKind,
          decision: 'pending',
        },
        select: fields,
      });
      if (existing) return { application: existing, existing: true };
      if ((await tx.visaApplication.count({ where: { userId, decision: 'pending' } })) >= limit)
        throw new ApplicationLimitError(limit);
      const tripId = input.tripId
        ? ((
            await tx.trip.findFirst({
              where: { id: input.tripId, userId },
              select: { id: true },
            })
          )?.id ?? null)
        : null;
      const application = await tx.visaApplication.create({
        data: {
          userId,
          passportCountryCode,
          destinationCode: input.destinationCode,
          visaKind: input.visaKind,
          tripId,
        },
        select: fields,
      });
      return { application, existing: false };
    },
    { isolationLevel: 'Serializable' },
  );
}

/**
 * Updates the steps (owner only). Re-opening a decided application counts toward the limit.
 * Returns null when not found.
 */
export async function updateApplication(
  db: Db,
  userId: string,
  id: string,
  input: ApplicationUpdateInput,
  now = new Date(),
  limit = MAX_ACTIVE_VISA_APPLICATIONS,
) {
  return db.$transaction(async (tx) => {
    const current = await tx.visaApplication.findFirst({ where: { id, userId }, select: fields });
    if (!current) return null;
    const next = applyApplicationUpdate(current, input, now);
    if (current.decision !== 'pending' && next.decision === 'pending') {
      if ((await tx.visaApplication.count({ where: { userId, decision: 'pending' } })) >= limit)
        throw new ApplicationLimitError(limit);
    }
    return tx.visaApplication.update({ where: { id }, data: next, select: fields });
  });
}

export async function deleteApplication(db: Db, userId: string, id: string) {
  const { count } = await db.visaApplication.deleteMany({ where: { id, userId } });
  return count > 0;
}

/** Applications with an appointment from `fromDay` (for the "appointment tomorrow" notice). */
export function reminderCandidates(db: Db, fromDay: string) {
  return db.visaApplication.findMany({
    where: {
      decision: 'pending',
      remindAppointment: true,
      appliedAt: null,
      appointmentDate: { gte: new Date(`${fromDay}T00:00:00Z`) },
    },
    include: {
      reminderLogs: { select: { kind: true, step: true } },
      user: { select: { id: true, locale: true, deletedAt: true } },
    },
  });
}

/** Writes the log row first; false when it was already sent (once only). */
export async function claimApplicationReminder(
  db: Db,
  applicationId: string,
  kind: string,
  step: string,
  now = new Date(),
) {
  try {
    await db.visaApplicationReminderLog.create({
      data: { applicationId, kind, step, sentAt: now },
    });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return false;
    throw error;
  }
}
