import {
  PASSPORT_RULE_DRAFT,
  staleCutoff,
  type PassportReminderStep,
  type PassportRuleInput,
} from '@travelapp/core';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/**
 * Passport validity (Pasport müddəti): the expiry date of the user's primary passport
 * (AES-GCM, "YYYY-MM-DD", no plaintext derivative), reminder logs and the admin rules.
 */

export interface PrimaryPassport {
  id: string;
  countryCode: string;
  /** Decrypted YYYY-MM-DD, or null. */
  expiresOn: string | null;
  expirySetAt: Date | null;
  remindExpiry: boolean;
}

const decryptDay = (stored: string | null) => fieldCipher().decryptNullable(stored);

export async function getPrimaryPassport(
  db: Db | Tx,
  userId: string,
): Promise<PrimaryPassport | null> {
  const p = await db.passport.findFirst({
    where: { userId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });
  if (!p) return null;
  return {
    id: p.id,
    countryCode: p.countryCode,
    expiresOn: decryptDay(p.expiresOn),
    expirySetAt: p.expirySetAt,
    remindExpiry: p.remindExpiry,
  };
}

/** Decrypts a passport row as included on the session user (`user.passports[0]`). */
export function passportExpiryOf(p: { expiresOn: string | null } | null | undefined) {
  return p ? decryptDay(p.expiresOn) : null;
}

export interface SavePassportInput {
  countryCode: string;
  /** undefined = keep; null = clear; "YYYY-MM-DD" = set. */
  expiresOn?: string | null;
  /** undefined = keep. */
  remindExpiry?: boolean;
}

/**
 * Profile save: updates the primary passport **in place** (creates it when missing), so the
 * expiry survives ordinary saves. Changing the country clears the expiry and its reminder logs
 * (another document) unless a different date is given in the same save. Changing or clearing
 * the date resets the logs. Run inside the profile transaction.
 */
export async function savePrimaryPassport(
  tx: Tx,
  userId: string,
  input: SavePassportInput,
  now = new Date(),
) {
  const rows = await tx.passport.findMany({
    where: { userId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });
  const [current, ...others] = rows;
  // MVP: one passport per user; legacy extra rows are removed.
  if (others.length)
    await tx.passport.deleteMany({ where: { id: { in: others.map((o) => o.id) } } });
  if (!current) {
    const expiresOn = input.expiresOn ?? null;
    return tx.passport.create({
      data: {
        userId,
        countryCode: input.countryCode,
        isPrimary: true,
        expiresOn: fieldCipher().encryptNullable(expiresOn),
        expirySetAt: expiresOn ? now : null,
        remindExpiry: input.remindExpiry ?? true,
      },
    });
  }
  const old = decryptDay(current.expiresOn);
  let next = input.expiresOn === undefined ? old : input.expiresOn;
  const countryChanged = current.countryCode !== input.countryCode;
  if (countryChanged && next === old) next = null;
  const dateChanged = next !== old;
  if (dateChanged) await tx.passportReminderLog.deleteMany({ where: { passportId: current.id } });
  return tx.passport.update({
    where: { id: current.id },
    data: {
      countryCode: input.countryCode,
      isPrimary: true,
      ...(dateChanged
        ? { expiresOn: fieldCipher().encryptNullable(next), expirySetAt: next ? now : null }
        : {}),
      ...(input.remindExpiry === undefined ? {} : { remindExpiry: input.remindExpiry }),
    },
  });
}

// ---------- Rules ----------

/** Public rule fields: never verifiedBy / lastVerifiedAt / reviewNote. */
export const publicRuleSelect = {
  destinationCode: true,
  basis: true,
  extraMonths: true,
  blankPages: true,
  idCardAccepted: true,
  sourceUrl: true,
} as const;

export type PublicPassportRule = Prisma.PassportValidityRuleGetPayload<{
  select: typeof publicRuleSelect;
}>;

const verifiedOnly = { verifiedBy: { not: PASSPORT_RULE_DRAFT } };

/** Rules users may see for a passport (admin-verified only, unless `includeDrafts`). */
export function rulesFor(
  db: Db | Tx,
  passportCountryCode: string,
  opts: { includeDrafts?: boolean } = {},
): Promise<PublicPassportRule[]> {
  return db.passportValidityRule.findMany({
    where: {
      passportCountryCode: passportCountryCode.toUpperCase(),
      ...(opts.includeDrafts ? {} : verifiedOnly),
    },
    select: publicRuleSelect,
    orderBy: { destinationCode: 'asc' },
  });
}

/** One verified rule, or null (drafts are never returned). */
export function ruleFor(db: Db | Tx, passportCountryCode: string, destinationCode: string) {
  return db.passportValidityRule.findFirst({
    where: {
      passportCountryCode: passportCountryCode.toUpperCase(),
      destinationCode: destinationCode.toUpperCase(),
      ...verifiedOnly,
    },
    select: publicRuleSelect,
  });
}

/** Admin list: drafts first, then the oldest checks. */
export async function listRules(db: Db) {
  const rows = await db.passportValidityRule.findMany({
    orderBy: [
      { lastVerifiedAt: 'asc' },
      { passportCountryCode: 'asc' },
      { destinationCode: 'asc' },
    ],
  });
  const draft = (r: { verifiedBy: string }) => (r.verifiedBy === PASSPORT_RULE_DRAFT ? 0 : 1);
  return rows.sort((a, b) => draft(a) - draft(b));
}

export function getRule(db: Db, id: string) {
  return db.passportValidityRule.findUnique({ where: { id } });
}

export class DuplicatePassportRuleError extends Error {
  constructor() {
    super('duplicate');
  }
}

/** Creates (no id) or updates a rule. A duplicate passport + destination pair throws. */
export async function saveRule(
  db: Db,
  input: PassportRuleInput,
  opts: { id?: string | null; verifierUserId?: string | null } = {},
) {
  const clash = await db.passportValidityRule.findUnique({
    where: {
      passportCountryCode_destinationCode: {
        passportCountryCode: input.passportCountryCode,
        destinationCode: input.destinationCode,
      },
    },
    select: { id: true },
  });
  if (clash && clash.id !== opts.id) throw new DuplicatePassportRuleError();
  const data = {
    ...input,
    verifiedByUserId:
      input.verifiedBy === PASSPORT_RULE_DRAFT ? null : (opts.verifierUserId ?? null),
  };
  if (opts.id) return db.passportValidityRule.update({ where: { id: opts.id }, data });
  return db.passportValidityRule.create({ data });
}

/** "Təsdiqlə": the admin checked the source; the rule becomes visible to users. */
export function verifyRule(
  db: Db,
  id: string,
  verifier: { name: string; userId: string },
  now = new Date(),
) {
  return db.passportValidityRule.update({
    where: { id },
    data: { lastVerifiedAt: now, verifiedBy: verifier.name, verifiedByUserId: verifier.userId },
  });
}

export function deleteRule(db: Db, id: string) {
  return db.passportValidityRule.deleteMany({ where: { id } });
}

/** Admin dashboard: drafts and rules not checked for 30 days (drafts included). */
export async function ruleStats(db: Db, now = new Date()) {
  const [total, stale, drafts] = await Promise.all([
    db.passportValidityRule.count(),
    db.passportValidityRule.count({ where: { lastVerifiedAt: { lt: staleCutoff(now) } } }),
    db.passportValidityRule.count({ where: { verifiedBy: PASSPORT_RULE_DRAFT } }),
  ]);
  return { total, stale, drafts };
}

// ---------- Reminders ----------

export interface ReminderBatchRow {
  id: string;
  userId: string;
  countryCode: string;
  /** Still encrypted: the worker decrypts in memory. */
  expiresOn: string;
  expirySetAt: Date | null;
  sentSteps: string[];
}

/** Passports with a date and reminders on, users not deleted; keyset pagination by id. */
export async function reminderBatch(
  db: Db,
  cursor: string | null,
  take = 500,
): Promise<ReminderBatchRow[]> {
  const rows = await db.passport.findMany({
    where: {
      expiresOn: { not: null },
      remindExpiry: true,
      user: { deletedAt: null },
      ...(cursor ? { id: { gt: cursor } } : {}),
    },
    orderBy: { id: 'asc' },
    take,
    select: {
      id: true,
      userId: true,
      countryCode: true,
      expiresOn: true,
      expirySetAt: true,
      expiryReminderLogs: { select: { step: true } },
    },
  });
  return rows.flatMap((r) =>
    r.expiresOn
      ? [
          {
            id: r.id,
            userId: r.userId,
            countryCode: r.countryCode,
            expiresOn: r.expiresOn,
            expirySetAt: r.expirySetAt,
            sentSteps: r.expiryReminderLogs.map((l) => l.step),
          },
        ]
      : [],
  );
}

/** Claim-then-send: inserts the log row first; false when it was already there. */
export async function claimPassportReminder(
  db: Db,
  passportId: string,
  step: PassportReminderStep,
  now = new Date(),
): Promise<boolean> {
  const r = await db.passportReminderLog.createMany({
    data: [{ passportId, step, sentAt: now }],
    skipDuplicates: true,
  });
  return r.count === 1;
}

/** Marks earlier, never-sent steps as done (they are not sent late). */
export function markPassportStepsDone(
  db: Db,
  passportId: string,
  steps: readonly PassportReminderStep[],
  now = new Date(),
) {
  if (!steps.length) return Promise.resolve({ count: 0 });
  return db.passportReminderLog.createMany({
    data: steps.map((step) => ({ passportId, step, sentAt: now })),
    skipDuplicates: true,
  });
}
