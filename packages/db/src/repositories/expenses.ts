import {
  balances as computeBalances,
  canAccessLedger,
  canConfirm,
  canEditExpense,
  canSettle,
  canWrite,
  expenseInputSchema,
  inviteInputSchema,
  inviteStatus,
  inviteUsesAllowed,
  isExpenseCurrency,
  ledgerLocked,
  minimalTransfers,
  parseAmountToCents,
  parseForm,
  participantNameSchema,
  sharesInTripCurrency,
  type Balance,
  type ConvertedAmount,
  type ExpenseActor,
  type ExpenseInput,
  type FieldErrors,
  type LedgerAccess,
} from '@travelapp/core';
import {
  hashInviteCode,
  hashInviteToken,
  isInviteToken,
  newInviteSecret,
} from '@travelapp/core/expenses-server';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { entitlements } from './billing';
import { isBlockedEitherWay, isSuspended } from './moderation';

/**
 * Trip expense split. Every read and write checks the caller's place in the ledger here:
 * owner, joined member, read-only member, or nobody (null / `not_found`, shown as 404).
 * Plain names and descriptions are encrypted; members only ever see participant ids and
 * display names, never user ids, e-mails or phones.
 */

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export type ExpenseErrorCode =
  | 'not_found'
  | 'read_only'
  | 'not_allowed'
  | 'expense_limit'
  | 'participant_limit'
  | 'currency_locked'
  | 'invite_invalid'
  | 'balance_not_zero'
  | 'name_required'
  | 'rate_error'
  | 'invalid';

export class ExpenseError extends Error {
  constructor(
    readonly code: ExpenseErrorCode,
    readonly extra: { limit?: number; premium?: boolean } = {},
  ) {
    super(`Expense ledger: ${code}`);
  }
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const todayOf = (now: Date) => iso(now);

const ledgerInclude = {
  trip: {
    select: { id: true, userId: true, destinationCode: true, startDate: true, endDate: true },
  },
  plan: {
    select: {
      id: true,
      ownerId: true,
      destinationCode: true,
      city: true,
      startDate: true,
      endDate: true,
    },
  },
  owner: { select: { id: true, displayName: true } },
  participants: {
    orderBy: { createdAt: 'asc' },
    include: { user: { select: { id: true, displayName: true } } },
  },
  expenses: {
    orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
    include: { shares: true },
  },
  settlements: { orderBy: { createdAt: 'desc' } },
} satisfies Prisma.ExpenseLedgerInclude;

type LedgerRow = Prisma.ExpenseLedgerGetPayload<{ include: typeof ledgerInclude }>;

export interface LedgerSubject {
  kind: 'trip' | 'plan';
  id: string;
  destinationCode: string;
  city: string | null;
  startDate: string;
  endDate: string;
}

export interface ParticipantRecord {
  id: string;
  /** Linked app user (internal only: never put into a view). */
  userId: string | null;
  /** Current display name of the linked user, or the decrypted plain name. */
  name: string | null;
  kind: 'user' | 'name';
  joinedVia: string;
  notify: boolean;
  removed: boolean;
  deleted: boolean;
  isOwner: boolean;
  createdAt: Date;
}

export interface ExpenseRecord {
  id: string;
  createdById: string | null;
  payerId: string;
  amountCents: number;
  currency: string;
  rateMicros: number;
  rateDate: string;
  rateSource: string;
  tripAmountCents: number;
  category: string;
  spentOn: string;
  description: string | null;
  splitMode: string;
  shares: { participantId: string; tripAmountCents: number }[];
  createdAt: Date;
}

export interface SettlementRecord {
  id: string;
  fromId: string;
  toId: string;
  tripAmountCents: number;
  settledOn: string;
  status: string;
  createdById: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}

export interface LedgerContext {
  id: string;
  ownerId: string;
  currency: string;
  subject: LedgerSubject;
  ownerName: string | null;
  participants: ParticipantRecord[];
  expenses: ExpenseRecord[];
  settlements: SettlementRecord[];
  balances: Balance[];
  /** Suggested transfers from confirmed data only. */
  transfers: { fromId: string; toId: string; amount: number }[];
  access: Exclude<LedgerAccess, 'none'>;
  /** 60 days after the trip: read-only for everyone. */
  locked: boolean;
  me: ParticipantRecord | null;
  actor: ExpenseActor;
  /** The viewer may write (owner or member, not locked). */
  writable: boolean;
}

function subjectOf(l: LedgerRow): LedgerSubject {
  if (l.trip)
    return {
      kind: 'trip',
      id: l.trip.id,
      destinationCode: l.trip.destinationCode,
      city: null,
      startDate: iso(l.trip.startDate),
      endDate: iso(l.trip.endDate),
    };
  if (l.plan)
    return {
      kind: 'plan',
      id: l.plan.id,
      destinationCode: l.plan.destinationCode,
      city: l.plan.city,
      startDate: iso(l.plan.startDate),
      endDate: iso(l.plan.endDate),
    };
  throw new Error('ledger without trip or plan');
}

function participantRecord(
  p: LedgerRow['participants'][number],
  ownerId: string,
): ParticipantRecord {
  return {
    id: p.id,
    userId: p.userId,
    name: p.user
      ? (p.user.displayName?.trim() ?? null) || null
      : fieldCipher().decryptNullable(p.name),
    kind: p.userId || p.deletedUser ? 'user' : 'name',
    joinedVia: p.joinedVia,
    notify: p.notify,
    removed: p.removedAt !== null,
    deleted: p.deletedUser && p.userId === null,
    isOwner: p.userId === ownerId && p.joinedVia === 'owner',
    createdAt: p.createdAt,
  };
}

function expenseRecord(e: LedgerRow['expenses'][number]): ExpenseRecord {
  return {
    id: e.id,
    createdById: e.createdById,
    payerId: e.payerId,
    amountCents: e.amountCents,
    currency: e.currency,
    rateMicros: e.rateMicros,
    rateDate: iso(e.rateDate),
    rateSource: e.rateSource,
    tripAmountCents: e.tripAmountCents,
    category: e.category,
    spentOn: iso(e.spentOn),
    description: fieldCipher().decryptNullable(e.description),
    splitMode: e.splitMode,
    shares: e.shares.map((s) => ({
      participantId: s.participantId,
      tripAmountCents: s.tripAmountCents,
    })),
    createdAt: e.createdAt,
  };
}

/** Whether the viewer is still an accepted member (or the owner) of the ledger's buddy plan. */
async function planMembership(db: Db | Tx, l: LedgerRow, userId: string) {
  if (!l.plan) return null;
  if (l.plan.ownerId === userId) return true;
  const r = await db.joinRequest.findUnique({
    where: { planId_requesterId: { planId: l.plan.id, requesterId: userId } },
    select: { status: true },
  });
  return r?.status === 'accepted';
}

async function buildContext(
  db: Db | Tx,
  l: LedgerRow,
  userId: string,
  now: Date,
): Promise<LedgerContext | null> {
  const participants = l.participants.map((p) => participantRecord(p, l.ownerId));
  const expenses = l.expenses.map(expenseRecord);
  const settlements: SettlementRecord[] = l.settlements.map((s) => ({
    id: s.id,
    fromId: s.fromId,
    toId: s.toId,
    tripAmountCents: s.tripAmountCents,
    settledOn: iso(s.settledOn),
    status: s.status,
    createdById: s.createdById,
    createdAt: s.createdAt,
    decidedAt: s.decidedAt,
  }));
  const bal = computeBalances(
    participants.map((p) => p.id),
    expenses,
    expenses.flatMap((e) => e.shares),
    settlements,
  );
  const me = participants.find((p) => p.userId === userId) ?? null;
  const isOwner = l.ownerId === userId;
  const restricted =
    !isOwner &&
    !!me &&
    ((await isSuspended(db, userId)) || (await isBlockedEitherWay(db, userId, l.ownerId)));
  const access = canAccessLedger({
    isOwner,
    participant: me ? { removedAt: me.removed ? new Date(0) : null } : null,
    balance: bal.find((b) => b.participantId === me?.id)?.balance ?? 0,
    planMember: me && !isOwner ? await planMembership(db, l, userId) : null,
    restricted,
  });
  if (access === 'none') return null;
  const subject = subjectOf(l);
  const locked = ledgerLocked(subject.endDate, todayOf(now));
  return {
    id: l.id,
    ownerId: l.ownerId,
    currency: l.currency,
    subject,
    ownerName: l.owner.displayName,
    participants,
    expenses,
    settlements,
    balances: bal,
    transfers: minimalTransfers(bal),
    access,
    locked,
    me,
    actor: { access, userId, participantId: me?.id ?? null },
    writable: canWrite(access, locked),
  };
}

/** The ledger as the viewer may see it, or null when they are not a member (404). */
export async function getLedger(
  db: Db | Tx,
  ledgerId: string,
  userId: string,
  now = new Date(),
): Promise<LedgerContext | null> {
  const l = await db.expenseLedger.findUnique({ where: { id: ledgerId }, include: ledgerInclude });
  return l ? buildContext(db, l, userId, now) : null;
}

export async function ledgerIdFor(db: Db, ref: { tripId: string } | { planId: string }) {
  const l = await db.expenseLedger.findUnique({
    where: 'tripId' in ref ? { tripId: ref.tripId } : { planId: ref.planId },
    select: { id: true },
  });
  return l?.id ?? null;
}

/** The ledger of a trip / plan for this viewer (null when there is none or they are not in it). */
export async function getLedgerFor(
  db: Db,
  ref: { tripId: string } | { planId: string },
  userId: string,
  now = new Date(),
) {
  const id = await ledgerIdFor(db, ref);
  return id ? getLedger(db, id, userId, now) : null;
}

async function requireLedger(db: Db | Tx, ledgerId: string, userId: string, now: Date) {
  const ctx = await getLedger(db, ledgerId, userId, now);
  if (!ctx) throw new ExpenseError('not_found');
  return ctx;
}

function requireWritable(ctx: LedgerContext) {
  if (!ctx.writable) throw new ExpenseError('read_only');
}

function requireOwner(ctx: LedgerContext) {
  requireWritable(ctx);
  if (ctx.access !== 'owner') throw new ExpenseError('not_allowed');
}

const activeCount = (ctx: LedgerContext) => ctx.participants.filter((p) => !p.removed).length;

async function seatLimit(db: Db | Tx, ownerId: string) {
  const plan = await entitlements(db as Db, ownerId);
  return { limit: plan.maxExpenseParticipants, premium: plan.premium };
}

/** Free seats left on the owner's plan (free 6, Premium 12 people; the owner counts). */
export async function seatsLeft(db: Db | Tx, ctx: LedgerContext) {
  const { limit } = await seatLimit(db, ctx.ownerId);
  return Math.max(0, limit - activeCount(ctx));
}

/** Plan limits for this ledger and how much is used. */
export async function ledgerUsage(db: Db, ctx: LedgerContext) {
  const plan = await entitlements(db, ctx.ownerId);
  return {
    participants: activeCount(ctx),
    maxParticipants: plan.maxExpenseParticipants,
    expenses: ctx.expenses.length,
    maxExpenses: plan.maxExpensesPerLedger,
    premium: plan.premium,
  };
}

// ---------- Create ----------

/**
 * Starts the ledger of a trip (its owner) or a buddy plan (the plan owner). Returns the existing
 * one if it is already there. Null when the user does not own the trip / plan.
 */
export async function createLedger(
  db: Db,
  userId: string,
  ref: { tripId: string } | { planId: string },
  currency: string,
  /** "Adınız" on the start form: members see the owner by this name (saved to the profile). */
  displayName?: unknown,
): Promise<string | null> {
  if (!isExpenseCurrency(currency)) throw new ExpenseError('invalid');
  if ('tripId' in ref) {
    const trip = await db.trip.findFirst({
      where: { id: ref.tripId, userId },
      select: { id: true },
    });
    if (!trip) return null;
  } else {
    const plan = await db.tripPlan.findFirst({
      where: { id: ref.planId, ownerId: userId },
      select: { id: true },
    });
    if (!plan) return null;
  }
  const existing = await ledgerIdFor(db, ref);
  if (existing) return existing;
  await setOwnName(db, userId, displayName);
  try {
    const l = await db.expenseLedger.create({
      data: {
        ...ref,
        ownerId: userId,
        currency,
        participants: { create: { userId, joinedVia: 'owner' } },
      },
    });
    return l.id;
  } catch (e) {
    // Two clicks at once: the unique trip / plan key keeps one ledger.
    const again = await ledgerIdFor(db, ref);
    if (again) return again;
    throw e;
  }
}

/** Changes the trip currency (owner; refused once the first expense exists). */
export async function setLedgerCurrency(
  db: Db,
  ledgerId: string,
  userId: string,
  currency: string,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireOwner(ctx);
  if (!isExpenseCurrency(currency)) throw new ExpenseError('invalid');
  const { count } = await db.expenseLedger.updateMany({
    where: { id: ledgerId, expenses: { none: {} } },
    data: { currency },
  });
  if (count === 0) throw new ExpenseError('currency_locked');
}

// ---------- Expenses ----------

export type ConvertFn = (
  amountCents: number,
  currency: string,
  tripCurrency: string,
  date: string,
) => Promise<ConvertedAmount | null>;

export type ExpenseWriteResult = { ok: true; id: string } | { ok: false; errors: FieldErrors };

/** New expenses use active participants; an edit may keep removed ones already on it. */
function parseExpense(
  ctx: LedgerContext,
  raw: Record<string, unknown>,
  now: Date,
  current?: ExpenseRecord,
) {
  const active = ctx.participants.filter((p) => !p.removed).map((p) => p.id);
  const split = current ? current.shares.map((s) => s.participantId) : [];
  return parseForm(
    expenseInputSchema({
      today: todayOf(now),
      tripStart: ctx.subject.startDate,
      participantIds: [...new Set([...active, ...split])],
      payerIds: [...new Set([...active, ...(current ? [current.payerId] : [])])],
    }),
    raw,
  );
}

function involvedNotices(
  ctx: LedgerContext,
  actorUserId: string,
  input: { payerId: string; tripAmountCents: number; category: string },
  shares: { participantId: string; tripAmountCents: number }[],
) {
  const byId = new Map(ctx.participants.map((p) => [p.id, p]));
  const ids = new Set([input.payerId, ...shares.map((s) => s.participantId)]);
  return [...ids].flatMap((pid) => {
    const p = byId.get(pid);
    if (!p?.userId || p.userId === actorUserId || p.removed) return [];
    return [
      {
        ledgerId: ctx.id,
        participantId: pid,
        kind: 'added',
        actorUserId,
        amountCents: input.tripAmountCents,
        shareCents: shares.find((s) => s.participantId === pid)?.tripAmountCents ?? 0,
        category: input.category,
      },
    ];
  });
}

async function convertOrFail(convert: ConvertFn, ctx: LedgerContext, input: ExpenseInput) {
  const c = await convert(input.amountCents, input.currency, ctx.currency, input.spentOn).catch(
    () => null,
  );
  if (!c) throw new ExpenseError('rate_error');
  return c;
}

/** Any member adds an expense (any payer, any split). Free 60 / Premium 300 per ledger. */
export async function addExpense(
  db: Db,
  ledgerId: string,
  userId: string,
  raw: Record<string, unknown>,
  deps: { convert: ConvertFn; now?: Date },
): Promise<ExpenseWriteResult> {
  const now = deps.now ?? new Date();
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireWritable(ctx);
  const plan = await entitlements(db, ctx.ownerId);
  if (ctx.expenses.length >= plan.maxExpensesPerLedger)
    throw new ExpenseError('expense_limit', {
      limit: plan.maxExpensesPerLedger,
      premium: plan.premium,
    });
  const parsed = parseExpense(ctx, raw, now);
  if (!parsed.ok) return parsed;
  const input = parsed.data;
  const c = await convertOrFail(deps.convert, ctx, input);
  const shares = sharesInTripCurrency(c.tripAmountCents, input.split);
  const id = await db.$transaction(async (tx) => {
    const count = await tx.expense.count({ where: { ledgerId } });
    if (count >= plan.maxExpensesPerLedger)
      throw new ExpenseError('expense_limit', {
        limit: plan.maxExpensesPerLedger,
        premium: plan.premium,
      });
    const e = await tx.expense.create({
      data: {
        ledgerId,
        createdById: userId,
        payerId: input.payerId,
        amountCents: input.amountCents,
        currency: input.currency,
        rateMicros: c.rateMicros,
        rateDate: day(c.rateDate),
        rateSource: c.rateSource,
        tripAmountCents: c.tripAmountCents,
        category: input.category,
        spentOn: day(input.spentOn),
        description: input.description ? fieldCipher().encrypt(input.description) : null,
        splitMode: input.split.mode,
        shares: { create: shares },
      },
    });
    const notices = involvedNotices(
      ctx,
      userId,
      { payerId: input.payerId, tripAmountCents: c.tripAmountCents, category: input.category },
      shares,
    );
    if (notices.length) await tx.expenseNotice.createMany({ data: notices });
    await tx.expenseLedger.update({ where: { id: ledgerId }, data: { updatedAt: now } });
    return e.id;
  });
  return { ok: true, id };
}

function editableExpense(ctx: LedgerContext, expenseId: string) {
  const e = ctx.expenses.find((x) => x.id === expenseId);
  if (!e) throw new ExpenseError('not_found');
  requireWritable(ctx);
  const payer = ctx.participants.find((p) => p.id === e.payerId);
  if (
    !canEditExpense(ctx.actor, {
      payerUserId: payer?.userId ?? null,
      payerIsPlainName: payer?.kind === 'name',
      createdById: e.createdById,
    })
  )
    throw new ExpenseError('not_allowed');
  return e;
}

/** Can the viewer edit / delete this expense? (for the detail sheet) */
export function mayEditExpense(ctx: LedgerContext, e: ExpenseRecord) {
  if (!ctx.writable) return false;
  const payer = ctx.participants.find((p) => p.id === e.payerId);
  return canEditExpense(ctx.actor, {
    payerUserId: payer?.userId ?? null,
    payerIsPlainName: payer?.kind === 'name',
    createdById: e.createdById,
  });
}

/**
 * Edits an expense (owner, the payer's user, or the creator when the payer is a plain name).
 * A new amount, currency or date fetches a new rate; otherwise the stored rate is kept.
 */
export async function updateExpense(
  db: Db,
  ledgerId: string,
  expenseId: string,
  userId: string,
  raw: Record<string, unknown>,
  deps: { convert: ConvertFn; now?: Date },
): Promise<ExpenseWriteResult> {
  const now = deps.now ?? new Date();
  const ctx = await requireLedger(db, ledgerId, userId, now);
  const current = editableExpense(ctx, expenseId);
  const parsed = parseExpense(ctx, raw, now, current);
  if (!parsed.ok) return parsed;
  const input = parsed.data;
  const same =
    input.amountCents === current.amountCents &&
    input.currency === current.currency &&
    input.spentOn === current.spentOn;
  const c: ConvertedAmount = same
    ? {
        tripAmountCents: current.tripAmountCents,
        rateMicros: current.rateMicros,
        rateDate: current.rateDate,
        rateSource: current.rateSource,
      }
    : await convertOrFail(deps.convert, ctx, input);
  const shares = sharesInTripCurrency(c.tripAmountCents, input.split);
  await db.$transaction(async (tx) => {
    await tx.expenseShare.deleteMany({ where: { expenseId } });
    await tx.expense.update({
      where: { id: expenseId },
      data: {
        payerId: input.payerId,
        amountCents: input.amountCents,
        currency: input.currency,
        rateMicros: c.rateMicros,
        rateDate: day(c.rateDate),
        rateSource: c.rateSource,
        tripAmountCents: c.tripAmountCents,
        category: input.category,
        spentOn: day(input.spentOn),
        description: input.description ? fieldCipher().encrypt(input.description) : null,
        splitMode: input.split.mode,
        shares: { create: shares },
      },
    });
  });
  return { ok: true, id: expenseId };
}

export async function deleteExpense(
  db: Db,
  ledgerId: string,
  expenseId: string,
  userId: string,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  editableExpense(ctx, expenseId);
  await db.expense.delete({ where: { id: expenseId } });
}

// ---------- Participants ----------

/** The owner adds a friend who is not in the app (plain name, encrypted). */
export async function addNameParticipant(
  db: Db,
  ledgerId: string,
  userId: string,
  rawName: unknown,
  now = new Date(),
): Promise<{ ok: true; id: string } | { ok: false; errors: FieldErrors }> {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireOwner(ctx);
  const name = participantNameSchema.safeParse(rawName);
  if (!name.success) return { ok: false, errors: { name: 'name_invalid' } };
  const seats = await seatLimit(db, ctx.ownerId);
  if (activeCount(ctx) >= seats.limit) throw new ExpenseError('participant_limit', seats);
  const p = await db.expenseParticipant.create({
    data: { ledgerId, name: fieldCipher().encrypt(name.data), joinedVia: 'name' },
  });
  return { ok: true, id: p.id };
}

const hasHistory = (ctx: LedgerContext, pid: string) =>
  ctx.expenses.some((e) => e.payerId === pid || e.shares.some((s) => s.participantId === pid)) ||
  ctx.settlements.some((s) => s.fromId === pid || s.toId === pid);

/**
 * The owner removes a participant: kept in history and balances (soft) when they have any
 * expenses or settle-ups, deleted otherwise. The owner cannot be removed.
 */
export async function removeParticipant(
  db: Db,
  ledgerId: string,
  participantId: string,
  userId: string,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireOwner(ctx);
  const p = ctx.participants.find((x) => x.id === participantId);
  if (!p) throw new ExpenseError('not_found');
  if (p.userId === ctx.ownerId) throw new ExpenseError('not_allowed');
  if (hasHistory(ctx, participantId))
    await db.expenseParticipant.update({ where: { id: participantId }, data: { removedAt: now } });
  else await db.expenseParticipant.delete({ where: { id: participantId } });
}

/** "Xərclərdən çıx": a member leaves, only with a balance of 0 (stays in history as removed). */
export async function leaveLedger(db: Db, ledgerId: string, userId: string, now = new Date()) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  if (ctx.access === 'owner' || !ctx.me) throw new ExpenseError('not_allowed');
  if (ctx.me.removed) return;
  const b = ctx.balances.find((x) => x.participantId === ctx.me?.id)?.balance ?? 0;
  if (b !== 0) throw new ExpenseError('balance_not_zero');
  if (hasHistory(ctx, ctx.me.id))
    await db.expenseParticipant.update({ where: { id: ctx.me.id }, data: { removedAt: now } });
  else await db.expenseParticipant.delete({ where: { id: ctx.me.id } });
}

/** One mute switch per member per ledger (default on). */
export async function setNotify(
  db: Db,
  ledgerId: string,
  userId: string,
  notify: boolean,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  if (!ctx.me) throw new ExpenseError('not_allowed');
  await db.expenseParticipant.update({ where: { id: ctx.me.id }, data: { notify } });
}

/**
 * Buddy plan: an accepted member taps "Xərclərə qoşul". Needs a display name; counts a seat.
 * A member who had left joins again on the same participant.
 */
export async function joinPlanLedger(
  db: Db,
  planId: string,
  userId: string,
  opts: { displayName?: string | null; now?: Date } = {},
): Promise<string> {
  const now = opts.now ?? new Date();
  const l = await db.expenseLedger.findUnique({
    where: { planId },
    include: { participants: { select: { id: true, userId: true, removedAt: true } } },
  });
  if (!l) throw new ExpenseError('not_found');
  const req = await db.joinRequest.findUnique({
    where: { planId_requesterId: { planId, requesterId: userId } },
    select: { status: true, plan: { select: { endDate: true } } },
  });
  if (req?.status !== 'accepted') throw new ExpenseError('not_found');
  if (ledgerLocked(iso(req.plan.endDate), todayOf(now))) throw new ExpenseError('read_only');
  if ((await isSuspended(db, userId)) || (await isBlockedEitherWay(db, userId, l.ownerId)))
    throw new ExpenseError('not_found');
  await ensureDisplayName(db, userId, opts.displayName);
  const mine = l.participants.find((p) => p.userId === userId);
  if (mine && !mine.removedAt) return l.id;
  const seats = await seatLimit(db, l.ownerId);
  if (l.participants.filter((p) => !p.removedAt).length >= seats.limit)
    throw new ExpenseError('participant_limit', seats);
  if (mine)
    await db.expenseParticipant.update({ where: { id: mine.id }, data: { removedAt: null } });
  else await db.expenseParticipant.create({ data: { ledgerId: l.id, userId, joinedVia: 'buddy' } });
  return l.id;
}

/** Typed name wins (validated, saved to the profile); else the profile name; else name_required. */
async function setOwnName(db: Db, userId: string, typed: unknown) {
  if (typed !== undefined && typed !== null && String(typed).trim() !== '') {
    const name = participantNameSchema.safeParse(typed);
    if (!name.success) throw new ExpenseError('name_required');
    await db.user.update({ where: { id: userId }, data: { displayName: name.data } });
    return;
  }
  await ensureDisplayName(db, userId, null);
}

async function ensureDisplayName(db: Db | Tx, userId: string, typed?: string | null) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  if (u?.displayName?.trim()) return;
  const name = participantNameSchema.safeParse(typed ?? '');
  if (!name.success) throw new ExpenseError('name_required');
  await db.user.update({ where: { id: userId }, data: { displayName: name.data } });
}

// ---------- Settle-ups ----------

function settlementNotice(
  ctx: LedgerContext,
  kind: 'confirmAsk' | 'markedPaid' | 'confirmed' | 'declined',
  toParticipantId: string,
  actorUserId: string,
  amount: number,
) {
  const p = ctx.participants.find((x) => x.id === toParticipantId);
  if (!p?.userId || p.userId === actorUserId) return [];
  return [
    {
      ledgerId: ctx.id,
      participantId: toParticipantId,
      kind,
      actorUserId,
      amountCents: amount,
    },
  ];
}

/**
 * "Ödədim" (payer → pending), "Aldım" (receiver → confirmed) or "Ödənildi kimi qeyd et"
 * (owner → confirmed). Only confirmed settlements count in balances.
 */
export async function createSettlement(
  db: Db,
  ledgerId: string,
  userId: string,
  raw: { fromId?: unknown; toId?: unknown; amount?: unknown; amountCents?: unknown },
  now = new Date(),
): Promise<{ id: string; status: 'pending' | 'confirmed' }> {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireWritable(ctx);
  const fromId = String(raw.fromId ?? '');
  const toId = String(raw.toId ?? '');
  const amount =
    typeof raw.amountCents === 'number' && Number.isInteger(raw.amountCents)
      ? raw.amountCents
      : parseAmountToCents(raw.amount);
  const ids = new Set(ctx.participants.map((p) => p.id));
  if (!ids.has(fromId) || !ids.has(toId) || fromId === toId || !amount || amount <= 0)
    throw new ExpenseError('invalid');
  const status = canSettle(ctx.actor, { fromId, toId });
  if (status === 'none') throw new ExpenseError('not_allowed');
  const toParticipant = ctx.participants.find((p) => p.id === toId);
  // A plain-name or deleted receiver cannot confirm: the owner does.
  const askId = toParticipant?.userId
    ? toId
    : (ctx.participants.find((p) => p.userId === ctx.ownerId)?.id ?? toId);
  const s = await db.$transaction(async (tx) => {
    const created = await tx.expenseSettlement.create({
      data: {
        ledgerId,
        fromId,
        toId,
        tripAmountCents: amount,
        settledOn: day(todayOf(now)),
        status,
        createdById: userId,
        ...(status === 'confirmed' ? { confirmedById: userId, decidedAt: now } : {}),
      },
    });
    const notices =
      status === 'pending'
        ? settlementNotice(ctx, 'confirmAsk', askId, userId, amount)
        : settlementNotice(ctx, 'markedPaid', fromId, userId, amount);
    if (notices.length) await tx.expenseNotice.createMany({ data: notices });
    return created;
  });
  return { id: s.id, status };
}

/** "Aldım" / "Almamışam" on a pending settlement (the receiver or the owner). */
export async function decideSettlement(
  db: Db,
  ledgerId: string,
  settlementId: string,
  userId: string,
  decision: 'confirm' | 'decline',
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireWritable(ctx);
  const s = ctx.settlements.find((x) => x.id === settlementId);
  if (!s) throw new ExpenseError('not_found');
  if (s.status !== 'pending') throw new ExpenseError('invalid');
  if (!canConfirm(ctx.actor, s)) throw new ExpenseError('not_allowed');
  const status = decision === 'confirm' ? 'confirmed' : 'declined';
  await db.$transaction(async (tx) => {
    const { count } = await tx.expenseSettlement.updateMany({
      where: { id: settlementId, status: 'pending' },
      data: { status, confirmedById: userId, decidedAt: now },
    });
    if (count === 0) throw new ExpenseError('invalid');
    const notices = settlementNotice(ctx, status, s.fromId, userId, s.tripAmountCents);
    if (notices.length) await tx.expenseNotice.createMany({ data: notices });
  });
  return status;
}

/** "Geri al": undoes a confirmed (or declined) settlement (the receiver or the owner). */
export async function undoSettlement(
  db: Db,
  ledgerId: string,
  settlementId: string,
  userId: string,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireWritable(ctx);
  const s = ctx.settlements.find((x) => x.id === settlementId);
  if (!s) throw new ExpenseError('not_found');
  if (s.status === 'pending') throw new ExpenseError('invalid');
  if (!canConfirm(ctx.actor, s)) throw new ExpenseError('not_allowed');
  await db.expenseSettlement.delete({ where: { id: settlementId } });
}

// ---------- Invites ----------

/**
 * The owner creates an invite link + code (1 / 7 / 14 days, 1–11 uses, never more than the free
 * seats). A name invite (for a plain-name participant) has one use. The token and code are
 * returned once; only their hashes are stored.
 */
export async function createInvite(
  db: Db,
  ledgerId: string,
  userId: string,
  raw: Record<string, unknown>,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  requireOwner(ctx);
  const parsed = parseForm(inviteInputSchema, raw);
  if (!parsed.ok) return parsed;
  const input = parsed.data;
  let maxUses = input.maxUses;
  if (input.participantId) {
    const p = ctx.participants.find((x) => x.id === input.participantId);
    if (!p || p.kind !== 'name' || p.removed || p.deleted) throw new ExpenseError('invalid');
    maxUses = 1;
  } else {
    const seats = await seatLimit(db, ctx.ownerId);
    const left = inviteUsesAllowed(seats.limit - activeCount(ctx));
    if (left === 0) throw new ExpenseError('participant_limit', seats);
    if (maxUses > left) return { ok: false as const, errors: { maxUses: 'uses_invalid' } };
  }
  const secret = newInviteSecret();
  const invite = await db.expenseInvite.create({
    data: {
      ledgerId,
      createdById: userId,
      tokenHash: secret.tokenHash,
      codeHash: secret.codeHash,
      participantId: input.participantId,
      maxUses,
      expiresAt: new Date(now.getTime() + input.ttlDays * 86_400_000),
    },
  });
  return {
    ok: true as const,
    invite: {
      id: invite.id,
      token: secret.token,
      code: secret.code,
      expiresAt: invite.expiresAt,
      maxUses,
      participantId: input.participantId,
    },
  };
}

/** Invites of the ledger (owner): active ones, and expired / used-up ones for 7 more days. */
export async function listInvites(db: Db, ledgerId: string, userId: string, now = new Date()) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  if (ctx.access !== 'owner') throw new ExpenseError('not_allowed');
  const rows = await db.expenseInvite.findMany({
    where: {
      ledgerId,
      revokedAt: null,
      expiresAt: { gt: new Date(now.getTime() - 7 * 86_400_000) },
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows
    .map((r) => ({
      id: r.id,
      participantId: r.participantId,
      maxUses: r.maxUses,
      uses: r.uses,
      expiresAt: r.expiresAt,
      createdAt: r.createdAt,
      status: inviteStatus(r, now),
    }))
    .filter(
      (r) =>
        r.status === 'ok' ||
        // used up: hidden 7 days after it was created
        (r.status === 'usedUp' && r.createdAt.getTime() > now.getTime() - 7 * 86_400_000) ||
        r.status === 'expired',
    );
}

export async function revokeInvite(
  db: Db,
  ledgerId: string,
  inviteId: string,
  userId: string,
  now = new Date(),
) {
  const ctx = await requireLedger(db, ledgerId, userId, now);
  if (ctx.access !== 'owner') throw new ExpenseError('not_allowed');
  const { count } = await db.expenseInvite.updateMany({
    where: { id: inviteId, ledgerId, revokedAt: null },
    data: { revokedAt: now },
  });
  if (count === 0) throw new ExpenseError('not_found');
}

export type InviteSecretInput = { token?: unknown; code?: unknown };

async function findInvite(db: Db | Tx, secret: InviteSecretInput) {
  const where = isInviteToken(secret.token)
    ? { tokenHash: hashInviteToken(secret.token) }
    : typeof secret.code === 'string' && hashInviteCode(secret.code)
      ? { codeHash: hashInviteCode(secret.code) ?? '' }
      : null;
  if (!where) return null;
  return db.expenseInvite.findUnique({
    where,
    include: {
      ledger: { include: ledgerInclude },
      participant: { select: { id: true, name: true, userId: true, removedAt: true } },
    },
  });
}

/**
 * Checks an invite for this user. Expired, revoked, used-up, unknown and blocked-by-owner
 * invites, a locked ledger and a suspended user all give the same `invite_invalid`.
 */
async function checkInvite(db: Db | Tx, userId: string, secret: InviteSecretInput, now: Date) {
  const inv = await findInvite(db, secret);
  if (!inv) throw new ExpenseError('invite_invalid');
  const l = inv.ledger;
  const mine = l.participants.find((p) => p.userId === userId);
  const alreadyMember = l.ownerId === userId || (!!mine && !mine.removedAt);
  if (alreadyMember) return { inv, alreadyMember: true as const };
  if (inviteStatus(inv, now) !== 'ok') throw new ExpenseError('invite_invalid');
  if (ledgerLocked(subjectOf(l).endDate, todayOf(now))) throw new ExpenseError('invite_invalid');
  if ((await isSuspended(db, userId)) || (await isBlockedEitherWay(db, userId, l.ownerId)))
    throw new ExpenseError('invite_invalid');
  if (inv.participant && (inv.participant.userId || inv.participant.removedAt))
    throw new ExpenseError('invite_invalid');
  return { inv, alreadyMember: false as const };
}

/** What the join screen shows after sign-in (nothing is shown before). */
export async function previewInvite(
  db: Db,
  userId: string,
  secret: InviteSecretInput,
  now = new Date(),
) {
  const { inv, alreadyMember } = await checkInvite(db, userId, secret, now);
  const l = inv.ledger;
  const user = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  return {
    ledgerId: l.id,
    alreadyMember,
    ownerName: l.owner.displayName,
    subject: subjectOf(l),
    memberCount: l.participants.filter((p) => !p.removedAt).length,
    /** Name invite: the plain name this user will take over. */
    linkName: inv.participant ? fieldCipher().decryptNullable(inv.participant.name) : null,
    myName: user?.displayName?.trim() || null,
  };
}

/**
 * "Qoşul": joins in one transaction (re-checks status, seats, blocks and suspension), or
 * takes over a plain-name participant (name invite). An existing member goes straight to the
 * ledger without using the invite. Returns the ledger id.
 */
export async function acceptInvite(
  db: Db,
  userId: string,
  secret: InviteSecretInput & { displayName?: unknown },
  now = new Date(),
): Promise<{ ledgerId: string; joined: boolean }> {
  return db.$transaction(async (tx) => {
    const { inv, alreadyMember } = await checkInvite(tx, userId, secret, now);
    const l = inv.ledger;
    if (alreadyMember) return { ledgerId: l.id, joined: false };
    await ensureDisplayName(
      tx,
      userId,
      typeof secret.displayName === 'string' ? secret.displayName : null,
    );
    const { count } = await tx.expenseInvite.updateMany({
      where: { id: inv.id, uses: { lt: inv.maxUses }, revokedAt: null },
      data: { uses: { increment: 1 } },
    });
    if (count === 0) throw new ExpenseError('invite_invalid');
    const mine = l.participants.find((p) => p.userId === userId);
    if (inv.participant) {
      if (mine) await tx.expenseParticipant.delete({ where: { id: mine.id } }).catch(() => null);
      // Linking: history and balance stay with the participant; the plain name is erased.
      const linked = await tx.expenseParticipant.updateMany({
        where: { id: inv.participant.id, userId: null, removedAt: null },
        data: { userId, name: null, deletedUser: false },
      });
      if (linked.count === 0) throw new ExpenseError('invite_invalid');
      return { ledgerId: l.id, joined: true };
    }
    const seats = await seatLimit(tx, l.ownerId);
    const active = await tx.expenseParticipant.count({
      where: { ledgerId: l.id, removedAt: null },
    });
    if (active >= seats.limit) throw new ExpenseError('participant_limit', seats);
    if (mine)
      await tx.expenseParticipant.update({ where: { id: mine.id }, data: { removedAt: null } });
    else
      await tx.expenseParticipant.create({
        data: { ledgerId: l.id, userId, joinedVia: 'invite' },
      });
    return { ledgerId: l.id, joined: true };
  });
}

// ---------- Lists ----------

/** "Paylaşılan xərclər": ledgers the user joined but does not own, with their balance. */
export async function sharedLedgers(db: Db, userId: string, now = new Date()) {
  const rows = await db.expenseLedger.findMany({
    where: { ownerId: { not: userId }, participants: { some: { userId } } },
    include: ledgerInclude,
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  const out: LedgerContext[] = [];
  for (const r of rows) {
    const ctx = await buildContext(db, r, userId, now);
    if (ctx) out.push(ctx);
  }
  return out;
}

export const myBalance = (ctx: LedgerContext) =>
  ctx.balances.find((b) => b.participantId === ctx.me?.id)?.balance ?? 0;

export const ledgerTotal = (ctx: LedgerContext) =>
  ctx.expenses.reduce((a, e) => a + e.tripAmountCents, 0);

// ---------- Worker: notices ----------

/** Unsent notices (oldest first) with what the worker needs to word and deliver them. */
export function unsentNotices(db: Db, take = 500) {
  return db.expenseNotice.findMany({
    where: { sentAt: null },
    orderBy: { createdAt: 'asc' },
    take,
    include: {
      participant: {
        select: {
          id: true,
          notify: true,
          removedAt: true,
          deletedUser: true,
          user: { include: { pushSubscriptions: true } },
        },
      },
      ledger: {
        select: {
          id: true,
          ownerId: true,
          currency: true,
          trip: { select: { id: true, destinationCode: true } },
          plan: { select: { id: true, destinationCode: true, city: true } },
        },
      },
    },
  });
}

export function markNoticesSent(db: Db, ids: string[], now = new Date()) {
  return db.expenseNotice.updateMany({ where: { id: { in: ids } }, data: { sentAt: now } });
}

/** Display name of a user as members of this ledger see it ("" when none). */
export async function memberName(db: Db, userId: string | null) {
  if (!userId) return '';
  const u = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  return u?.displayName?.trim() ?? '';
}

/** Balance of one participant (trip currency), for the merged "N new expenses" message. */
export async function participantBalance(db: Db, ledgerId: string, participantId: string) {
  const l = await db.expenseLedger.findUnique({ where: { id: ledgerId }, include: ledgerInclude });
  if (!l) return 0;
  const participants = l.participants.map((p) => p.id);
  const expenses = l.expenses.map((e) => ({
    payerId: e.payerId,
    tripAmountCents: e.tripAmountCents,
  }));
  const shares = l.expenses.flatMap((e) => e.shares);
  return (
    computeBalances(participants, expenses, shares, l.settlements).find(
      (b) => b.participantId === participantId,
    )?.balance ?? 0
  );
}

// ---------- Export and deletion ----------

/**
 * For the data export: ledgers the user owns or takes part in, with their own expenses'
 * descriptions decrypted, all amounts, rates and settle-ups. Plain names only in ledgers the
 * user owns; invites they created without tokens or codes.
 */
export async function exportLedgers(db: Db, userId: string) {
  const rows = await db.expenseLedger.findMany({
    where: { OR: [{ ownerId: userId }, { participants: { some: { userId } } }] },
    include: {
      ...ledgerInclude,
      invites: { where: { createdById: userId } },
    },
    orderBy: { createdAt: 'asc' },
  });
  const cipher = fieldCipher();
  return rows.map((l) => {
    const own = l.ownerId === userId;
    const me = l.participants.find((p) => p.userId === userId);
    return {
      id: l.id,
      role: own ? 'owner' : 'member',
      tripId: l.tripId,
      planId: l.planId,
      currency: l.currency,
      createdAt: l.createdAt,
      myParticipantId: me?.id ?? null,
      participants: l.participants.map((p) => ({
        id: p.id,
        kind: p.userId ? 'user' : p.deletedUser ? 'deleted' : 'name',
        name: p.userId
          ? (p.user?.displayName ?? null)
          : own
            ? cipher.decryptNullable(p.name)
            : null,
        joinedVia: p.joinedVia,
        removedAt: p.removedAt,
        ...(p.userId === userId ? { notify: p.notify } : {}),
      })),
      expenses: l.expenses.map((e) => ({
        id: e.id,
        payerId: e.payerId,
        createdByMe: e.createdById === userId,
        amountCents: e.amountCents,
        currency: e.currency,
        rateMicros: e.rateMicros,
        rateDate: iso(e.rateDate),
        rateSource: e.rateSource,
        tripAmountCents: e.tripAmountCents,
        category: e.category,
        spentOn: iso(e.spentOn),
        // Descriptions are personal to who wrote them: yours (or all in a ledger you own).
        description: e.createdById === userId || own ? cipher.decryptNullable(e.description) : null,
        splitMode: e.splitMode,
        shares: e.shares.map((s) => ({
          participantId: s.participantId,
          tripAmountCents: s.tripAmountCents,
        })),
      })),
      settlements: l.settlements.map((s) => ({
        id: s.id,
        fromId: s.fromId,
        toId: s.toId,
        tripAmountCents: s.tripAmountCents,
        settledOn: iso(s.settledOn),
        status: s.status,
        createdAt: s.createdAt,
        decidedAt: s.decidedAt,
      })),
      invitesCreated: l.invites.map((i) => ({
        id: i.id,
        nameInvite: i.participantId !== null,
        maxUses: i.maxUses,
        uses: i.uses,
        expiresAt: i.expiresAt,
        revokedAt: i.revokedAt,
        createdAt: i.createdAt,
      })),
    };
  });
}

/**
 * Before an account is deleted: in other people's ledgers the participant stays for the
 * others as "Silinmiş istifadəçi" (amounts kept) and the user's descriptions are erased.
 * Ledgers the user owns go with the account (cascade).
 */
export function forgetUserInLedgers(db: Db, userId: string) {
  return [
    db.expense.updateMany({
      where: {
        ledger: { ownerId: { not: userId } },
        OR: [{ createdById: userId }, { payer: { userId } }],
      },
      data: { description: null },
    }),
    db.expenseParticipant.updateMany({
      where: { userId, ledger: { ownerId: { not: userId } } },
      data: { deletedUser: true, name: null },
    }),
  ];
}
