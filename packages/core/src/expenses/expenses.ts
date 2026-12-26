import { z } from 'zod';
import { chatRisks } from '../buddy/chat';
import { convertCents, type RateTable } from '../travel/currency';
import { addDays } from '../travel/money';

/**
 * Trip expense split ("Səfər xərcləri bölgüsü"): who paid what, who owes whom, and the shortest
 * list of transfers that settles everyone. The app never moves money: it only calculates.
 * All amounts are integer minor units (cents).
 */

export const EXPENSE_CURRENCIES = ['AZN', 'USD', 'EUR', 'GEL', 'TRY'] as const;
export type ExpenseCurrency = (typeof EXPENSE_CURRENCIES)[number];
export const isExpenseCurrency = (v: unknown): v is ExpenseCurrency =>
  typeof v === 'string' && (EXPENSE_CURRENCIES as readonly string[]).includes(v);

/** Digits after the decimal point of each currency (all five use two). */
export const MINOR_UNITS: Record<ExpenseCurrency, number> = {
  AZN: 2,
  USD: 2,
  EUR: 2,
  GEL: 2,
  TRY: 2,
};

export const EXPENSE_CATEGORIES = [
  'flight',
  'hotel',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const INVITE_TTL_DAYS = [1, 7, 14] as const;
export type InviteTtlDays = (typeof INVITE_TTL_DAYS)[number];
export const INVITE_DEFAULT_TTL_DAYS: InviteTtlDays = 7;
export const INVITE_MAX_USES = 11;
export const INVITE_DEFAULT_USES = 5;

/** 100 000.00 in the expense currency. */
export const EXPENSE_MAX_CENTS = 10_000_000;
export const EXPENSE_DESCRIPTION_MAX = 120;
export const PARTICIPANT_NAME_MAX = 40;
/** Expenses may be dated up to 30 days before the trip starts (e.g. tickets). */
export const EXPENSE_DAYS_BEFORE_TRIP = 30;
/** The ledger stays editable until 60 days after the trip ends (same window as ratings). */
export const LEDGER_EDIT_DAYS_AFTER_END = 60;
/** A pending settlement older than this shows "Hələ təsdiqlənməyib". */
export const PENDING_STALE_DAYS = 14;
/** Expense notices to one member about one ledger are merged over this window. */
export const NOTICE_COALESCE_MINUTES = 10;
/** Exact minimum transfers up to this many people with a non-zero balance; greedy above. */
export const EXACT_TRANSFER_LIMIT = 12;

export const SETTLEMENT_STATUSES = ['pending', 'confirmed', 'declined'] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const EXPENSE_ERROR_CODES = [
  'amount_invalid',
  'amount_too_large',
  'currency_invalid',
  'category_invalid',
  'date_invalid',
  'date_future',
  'date_too_early',
  'description_too_long',
  'payer_invalid',
  'split_empty',
  'split_invalid',
  'split_mismatch',
  'name_invalid',
  'ttl_invalid',
  'uses_invalid',
] as const;
export type ExpenseErrorCode = (typeof EXPENSE_ERROR_CODES)[number];

// ---------- Parsing ----------

/**
 * A typed amount ("12,50", "12.5", "1 000", 12.5) in cents; null when it is not a positive
 * amount with at most two decimals.
 */
export function parseAmountToCents(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const cents = Math.round(raw * 100);
    return Math.abs(cents - raw * 100) < 1e-6 ? cents : null;
  }
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return cents > 0 ? cents : null;
}

/** Cents as a plain decimal string for form fields ("12.50"). */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

const nameText = z
  .string({ error: 'name_invalid' })
  .transform((v) => v.replace(/\s+/g, ' ').trim())
  .refine((v) => v.length >= 1 && [...v].length <= PARTICIPANT_NAME_MAX, 'name_invalid');

/** A plain-name participant or a display name typed on the join screen (1–40 characters). */
export const participantNameSchema = nameText;

export const inviteInputSchema = z.object({
  ttlDays: z.coerce
    .number({ error: 'ttl_invalid' })
    .refine((v) => (INVITE_TTL_DAYS as readonly number[]).includes(v), 'ttl_invalid')
    .default(INVITE_DEFAULT_TTL_DAYS),
  maxUses: z.coerce
    .number({ error: 'uses_invalid' })
    .int('uses_invalid')
    .min(1, 'uses_invalid')
    .max(INVITE_MAX_USES, 'uses_invalid')
    .default(INVITE_DEFAULT_USES),
  /** Name invite: this plain-name participant is taken over by whoever accepts (one use). */
  participantId: z
    .string()
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type InviteInput = z.output<typeof inviteInputSchema>;

export type ExpenseSplit =
  | { mode: 'equal'; participantIds: string[] }
  | { mode: 'exact'; shares: { participantId: string; cents: number }[] };

export interface ExpenseInput {
  payerId: string;
  amountCents: number;
  currency: ExpenseCurrency;
  category: ExpenseCategory;
  spentOn: string;
  description: string | null;
  split: ExpenseSplit;
}

/**
 * Expense fields. `participantIds` are the ledger's participants that may take part in a new
 * split (not removed); `payerIds` those that may pay (same list plus, on an edit, the current
 * payer). Dates: from 30 days before the trip starts up to today (no future dates).
 */
export function expenseInputSchema(opts: {
  today: string;
  tripStart: string;
  participantIds: readonly string[];
  payerIds?: readonly string[];
}) {
  const allowed = new Set(opts.participantIds);
  const payers = new Set(opts.payerIds ?? opts.participantIds);
  const earliest = addDays(opts.tripStart, -EXPENSE_DAYS_BEFORE_TRIP);
  return z
    .object({
      payerId: z.string({ error: 'payer_invalid' }).refine((v) => payers.has(v), 'payer_invalid'),
      amount: z.unknown(),
      currency: z.enum(EXPENSE_CURRENCIES, { error: 'currency_invalid' }),
      category: z.enum(EXPENSE_CATEGORIES, { error: 'category_invalid' }).default('other'),
      spentOn: z.iso
        .date('date_invalid')
        .refine((d) => d <= opts.today, 'date_future')
        .refine((d) => d >= earliest || d >= opts.today, 'date_too_early'),
      description: z
        .string({ error: 'description_too_long' })
        .nullish()
        .transform((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''))
        .refine((v) => [...v].length <= EXPENSE_DESCRIPTION_MAX, 'description_too_long')
        .transform((v) => (v === '' ? null : v)),
      splitMode: z.enum(['equal', 'exact'], { error: 'split_invalid' }).default('equal'),
      participantIds: z.array(z.string(), { error: 'split_invalid' }).optional(),
      shares: z.record(z.string(), z.unknown(), { error: 'split_invalid' }).optional(),
    })
    .transform((v, ctx): ExpenseInput => {
      const amountCents = parseAmountToCents(v.amount);
      if (amountCents === null) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: 'amount_invalid' });
        return z.NEVER;
      }
      if (amountCents > EXPENSE_MAX_CENTS) {
        ctx.addIssue({ code: 'custom', path: ['amount'], message: 'amount_too_large' });
        return z.NEVER;
      }
      const base = {
        payerId: v.payerId,
        amountCents,
        currency: v.currency,
        category: v.category,
        spentOn: v.spentOn,
        description: v.description,
      };
      if (v.splitMode === 'equal') {
        const ids = [...new Set(v.participantIds ?? [])];
        if (ids.length === 0) {
          ctx.addIssue({ code: 'custom', path: ['participantIds'], message: 'split_empty' });
          return z.NEVER;
        }
        if (ids.some((id) => !allowed.has(id))) {
          ctx.addIssue({ code: 'custom', path: ['participantIds'], message: 'split_invalid' });
          return z.NEVER;
        }
        return { ...base, split: { mode: 'equal', participantIds: ids } };
      }
      const shares: { participantId: string; cents: number }[] = [];
      for (const [participantId, raw] of Object.entries(v.shares ?? {})) {
        if (raw === '' || raw === null || raw === undefined || raw === 0 || raw === '0') continue;
        const cents = parseAmountToCents(raw);
        if (cents === null || !allowed.has(participantId)) {
          ctx.addIssue({ code: 'custom', path: ['shares'], message: 'split_invalid' });
          return z.NEVER;
        }
        shares.push({ participantId, cents });
      }
      if (shares.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['shares'], message: 'split_empty' });
        return z.NEVER;
      }
      if (
        !validateExact(
          amountCents,
          shares.map((s) => s.cents),
        ).ok
      ) {
        ctx.addIssue({ code: 'custom', path: ['shares'], message: 'split_mismatch' });
        return z.NEVER;
      }
      return { ...base, split: { mode: 'exact', shares } };
    });
}

// ---------- Splitting ----------

/**
 * Equal shares that add up exactly to the total: the remainder cents go to the first
 * participants in the given (stable) order. 1000 among 3 → 334 / 333 / 333.
 */
export function splitEqual(totalCents: number, participantIds: readonly string[]) {
  const n = participantIds.length;
  if (n === 0) return [];
  const base = Math.floor(totalCents / n);
  const rest = totalCents - base * n;
  return participantIds.map((participantId, i) => ({
    participantId,
    cents: base + (i < rest ? 1 : 0),
  }));
}

/** Exact amounts must add up to the total ("Qalıb" when short, "Artıqdır" when over). */
export function validateExact(totalCents: number, shares: readonly number[]) {
  const sum = shares.reduce((a, b) => a + b, 0);
  const diff = totalCents - sum;
  return diff === 0
    ? ({ ok: true, remaining: 0 } as const)
    : ({ ok: false, remaining: diff, code: 'split_mismatch' } as const);
}

/**
 * Splits `totalCents` in proportion to `weights` (largest remainder; ties to the earlier
 * entry), so the parts always add up exactly. Used to carry exact shares typed in the expense
 * currency over to the converted trip-currency total.
 */
export function allocateProportional(totalCents: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) return splitEqual(totalCents, weights.map(String)).map((s) => s.cents);
  const raw = weights.map((w) => (totalCents * w) / sum);
  const parts = raw.map(Math.floor);
  let left = totalCents - parts.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    parts[i] = (parts[i] ?? 0) + 1;
    left--;
  }
  return parts;
}

/** Trip-currency shares of an expense, after conversion (they add up to `tripAmountCents`). */
export function sharesInTripCurrency(
  tripAmountCents: number,
  split: ExpenseSplit,
): { participantId: string; tripAmountCents: number }[] {
  if (split.mode === 'equal')
    return splitEqual(tripAmountCents, split.participantIds).map((s) => ({
      participantId: s.participantId,
      tripAmountCents: s.cents,
    }));
  const parts = allocateProportional(
    tripAmountCents,
    split.shares.map((s) => s.cents),
  );
  return split.shares.map((s, i) => ({
    participantId: s.participantId,
    tripAmountCents: parts[i] ?? 0,
  }));
}

// ---------- Conversion ----------

export interface ConvertedAmount {
  tripAmountCents: number;
  /** Trip-currency units per 1 unit of the expense currency × 1 000 000. */
  rateMicros: number;
  rateDate: string;
  rateSource: string;
}

/** Shown and stored when no conversion was needed. */
export const SAME_CURRENCY_SOURCE = '—';

/**
 * Converts an expense to the trip currency once, rounding to the trip currency's minor unit.
 * Null when the table has no rate for one of the currencies (the expense is then refused,
 * never saved 1:1).
 */
export function convertWithRate(
  amountCents: number,
  currency: string,
  tripCurrency: string,
  table: RateTable,
): ConvertedAmount | null {
  if (currency === tripCurrency)
    return {
      tripAmountCents: amountCents,
      rateMicros: 1_000_000,
      rateDate: table.date,
      rateSource: SAME_CURRENCY_SOURCE,
    };
  const from = currency === 'AZN' ? 1 : table.aznPer[currency];
  const to = tripCurrency === 'AZN' ? 1 : table.aznPer[tripCurrency];
  const converted = convertCents(amountCents, currency, tripCurrency, table);
  if (!from || !to || converted === null) return null;
  return {
    tripAmountCents: converted,
    rateMicros: Math.round((from / to) * 1_000_000),
    rateDate: table.date,
    rateSource: table.source.slice(0, 10),
  };
}

/** "0.6312" for a stored rate (4 decimals, more when the rate is tiny). */
export function formatRate(rateMicros: number) {
  const r = rateMicros / 1_000_000;
  return r >= 0.01 ? r.toFixed(4) : r.toPrecision(4);
}

// ---------- Balances and transfers ----------

export interface BalanceExpense {
  payerId: string;
  tripAmountCents: number;
}
export interface BalanceShare {
  participantId: string;
  tripAmountCents: number;
}
export interface BalanceSettlement {
  fromId: string;
  toId: string;
  tripAmountCents: number;
  status: string;
}
export interface Balance {
  participantId: string;
  /** Spent for the group (sum of expenses this person paid). */
  paid: number;
  /** This person's part of all expenses. */
  share: number;
  /** Confirmed settle-ups this person paid / received. */
  sent: number;
  received: number;
  /** > 0: others owe this person ("alacaq"); < 0: this person owes ("borclu"). */
  balance: number;
}

/**
 * Per person: paid, share and balance (paid − share + sent − received). Only confirmed
 * settlements count; pending and declined ones change nothing. Balances add up to 0.
 */
export function balances(
  participantIds: readonly string[],
  expenses: readonly BalanceExpense[],
  shares: readonly BalanceShare[],
  settlements: readonly BalanceSettlement[],
): Balance[] {
  const rows = new Map<string, Balance>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { participantId: id, paid: 0, share: 0, sent: 0, received: 0, balance: 0 };
      rows.set(id, r);
    }
    return r;
  };
  for (const id of participantIds) row(id);
  for (const e of expenses) row(e.payerId).paid += e.tripAmountCents;
  for (const s of shares) row(s.participantId).share += s.tripAmountCents;
  for (const s of settlements) {
    if (s.status !== 'confirmed') continue;
    row(s.fromId).sent += s.tripAmountCents;
    row(s.toId).received += s.tripAmountCents;
  }
  for (const r of rows.values()) r.balance = r.paid - r.share + r.sent - r.received;
  return [...rows.values()];
}

export interface Transfer {
  fromId: string;
  toId: string;
  amount: number;
}

/** Greedy: the biggest debtor pays the biggest creditor, until everyone is at 0. */
function greedyTransfers(people: { id: string; balance: number; order: number }[]): Transfer[] {
  const debtors = people.filter((p) => p.balance < 0).map((p) => ({ ...p, left: -p.balance }));
  const creditors = people.filter((p) => p.balance > 0).map((p) => ({ ...p, left: p.balance }));
  const out: Transfer[] = [];
  const pick = <T extends { left: number; order: number }>(list: T[]) =>
    list.filter((x) => x.left > 0).sort((a, b) => b.left - a.left || a.order - b.order)[0];
  for (;;) {
    const d = pick(debtors);
    const c = pick(creditors);
    if (!d || !c) break;
    const amount = Math.min(d.left, c.left);
    out.push({ fromId: d.id, toId: c.id, amount });
    d.left -= amount;
    c.left -= amount;
  }
  return out;
}

/**
 * The shortest list of transfers that brings every balance to 0. Exact for up to 12 people
 * with a non-zero balance: the people are split into the largest number of groups whose
 * balances add up to 0 (subset DP); each group then needs size − 1 transfers. Above 12 a
 * greedy match is used. Never more than n − 1 transfers; the same input always gives the same
 * output (input order breaks ties).
 */
export function minimalTransfers(
  input: readonly { participantId: string; balance: number }[],
): Transfer[] {
  const people = input
    .map((p, order) => ({ id: p.participantId, balance: p.balance, order }))
    .filter((p) => p.balance !== 0);
  if (people.length === 0) return [];
  if (people.length > EXACT_TRANSFER_LIMIT) return sortTransfers(greedyTransfers(people), people);

  const n = people.length;
  const full = (1 << n) - 1;
  const sum = new Array<number>(1 << n).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    const low = mask & -mask;
    const i = 31 - Math.clz32(low);
    sum[mask] = (sum[mask ^ low] ?? 0) + (people[i]?.balance ?? 0);
  }
  // groups[mask]: most zero-sum groups the people in `mask` can be split into, when they are
  // added one at a time and a group closes each time the running sum is 0.
  const groups = new Array<number>(1 << n).fill(0);
  for (let mask = 1; mask <= full; mask++) {
    let best = 0;
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) best = Math.max(best, groups[mask ^ (1 << i)] ?? 0);
    groups[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }
  // Walk back to an order of people whose zero-sum prefixes are the groups.
  const order: number[] = [];
  let mask = full;
  while (mask) {
    const target = (groups[mask] ?? 0) - (sum[mask] === 0 ? 1 : 0);
    let chosen = -1;
    for (let i = n - 1; i >= 0; i--)
      if (mask & (1 << i) && groups[mask ^ (1 << i)] === target) {
        chosen = i;
        break;
      }
    if (chosen < 0) break; // cannot happen: some i always reaches the maximum
    order.push(chosen);
    mask ^= 1 << chosen;
  }
  order.reverse();
  const out: Transfer[] = [];
  let group: typeof people = [];
  let running = 0;
  for (const i of order) {
    const p = people[i];
    if (!p) continue;
    group.push(p);
    running += p.balance;
    if (running === 0) {
      out.push(...greedyTransfers(group));
      group = [];
    }
  }
  if (group.length) out.push(...greedyTransfers(group)); // balances that do not add up to 0
  return sortTransfers(out, people);
}

function sortTransfers(list: Transfer[], people: { id: string; order: number }[]) {
  const pos = new Map(people.map((p) => [p.id, p.order]));
  return list.sort(
    (a, b) =>
      b.amount - a.amount ||
      (pos.get(a.fromId) ?? 0) - (pos.get(b.fromId) ?? 0) ||
      (pos.get(a.toId) ?? 0) - (pos.get(b.toId) ?? 0),
  );
}

/** What the viewer's balance means in words: they owe, are owed, or are settled. */
export function balanceDirection(balance: number): 'owes' | 'owed' | 'settled' {
  return balance < 0 ? 'owes' : balance > 0 ? 'owed' : 'settled';
}

// ---------- Access and permissions ----------

export type LedgerAccess = 'owner' | 'edit' | 'readOnly' | 'none';

export interface LedgerAccessFacts {
  isOwner: boolean;
  /** The viewer's participant row, if any (removed rows included). */
  participant: { removedAt: Date | null } | null;
  /** The viewer's current balance (removed members keep read-only access while it is not 0). */
  balance: number;
  /**
   * Buddy plan ledgers: whether the viewer is still an accepted member of the plan. Members
   * who left the plan keep read-only access so debts stay visible. Null for trip ledgers.
   */
  planMember: boolean | null;
  /** Suspended, or blocked either way with the ledger owner: read-only. */
  restricted: boolean;
}

/** owner | edit (joined member) | readOnly | none (not a member: 404). */
export function canAccessLedger(f: LedgerAccessFacts): LedgerAccess {
  if (f.isOwner) return 'owner';
  if (!f.participant) return 'none';
  if (f.participant.removedAt) return f.balance !== 0 ? 'readOnly' : 'none';
  if (f.planMember === false || f.restricted) return 'readOnly';
  return 'edit';
}

/** Writes allowed for this access (owners and members while the ledger is not locked). */
export const canWrite = (access: LedgerAccess, locked: boolean) =>
  !locked && (access === 'owner' || access === 'edit');

/** Read-only for everyone from 60 days after the trip's last day; invites stop working too. */
export function ledgerLocked(endDate: string, today: string) {
  return today > addDays(endDate, LEDGER_EDIT_DAYS_AFTER_END);
}

export interface ExpenseActor {
  access: LedgerAccess;
  userId: string;
  participantId: string | null;
}

/**
 * Edit / delete an expense: the owner any; a member the expenses paid by their own linked
 * participant, and the ones they created when the payer is a plain name.
 */
export function canEditExpense(
  actor: ExpenseActor,
  expense: { payerUserId: string | null; payerIsPlainName: boolean; createdById: string | null },
): boolean {
  if (actor.access === 'owner') return true;
  if (actor.access !== 'edit') return false;
  if (expense.payerUserId && expense.payerUserId === actor.userId) return true;
  return expense.payerIsPlainName && expense.createdById === actor.userId;
}

/**
 * Marking a transfer as paid: the owner or the receiver → confirmed at once; the payer →
 * pending until the receiver (or the owner) confirms; anyone else → not allowed.
 */
export function canSettle(
  actor: ExpenseActor,
  s: { fromId: string; toId: string },
): 'confirmed' | 'pending' | 'none' {
  if (actor.access === 'owner') return 'confirmed';
  if (actor.access !== 'edit' || !actor.participantId) return 'none';
  if (actor.participantId === s.toId) return 'confirmed';
  if (actor.participantId === s.fromId) return 'pending';
  return 'none';
}

/** Confirm / decline a pending settlement, or undo a confirmed one: the receiver or the owner. */
export function canConfirm(actor: ExpenseActor, s: { toId: string }): boolean {
  if (actor.access === 'owner') return true;
  return actor.access === 'edit' && !!actor.participantId && actor.participantId === s.toId;
}

/** A pending settlement that has waited too long ("Hələ təsdiqlənməyib"). */
export function pendingIsStale(createdAt: Date, now: Date) {
  return now.getTime() - createdAt.getTime() > PENDING_STALE_DAYS * 86_400_000;
}

// ---------- Invites ----------

export type InviteStatus = 'ok' | 'expired' | 'revoked' | 'usedUp';

export function inviteStatus(
  invite: { expiresAt: Date; revokedAt: Date | null; uses: number; maxUses: number },
  now: Date,
): InviteStatus {
  if (invite.revokedAt) return 'revoked';
  if (invite.expiresAt.getTime() <= now.getTime()) return 'expired';
  if (invite.uses >= invite.maxUses) return 'usedUp';
  return 'ok';
}

/** Crockford base32 (no I, L, O, U). */
export const INVITE_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const INVITE_CODE_LENGTH = 8;

/** What a person typed ("xk4p-9qrt", "XK4P 9QRT", "xk4p9qrt") → "XK4P9QRT", or null. */
export function normalizeInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== INVITE_CODE_LENGTH) return null;
  for (const ch of s) if (!INVITE_CODE_ALPHABET.includes(ch)) return null;
  return s;
}

/** "XK4P9QRT" → "XK4P-9QRT". */
export const formatInviteCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Seats an invite may still offer: never more than the free seats, at most 11. */
export function inviteUsesAllowed(seatsLeft: number) {
  return Math.max(0, Math.min(INVITE_MAX_USES, seatsLeft));
}

// ---------- Names ----------

export interface NamedParticipant {
  id: string;
  /** Display name of the linked user, or the plain name. */
  name: string | null;
  deleted: boolean;
}

/**
 * Labels shown for participants: the name, "Üzv {n}" without one, the deleted-user label, and a
 * number suffix for duplicates ("Leyla", "Leyla (2)").
 */
export function participantLabels(
  list: readonly NamedParticipant[],
  t: { deleted: string; fallback: (n: number) => string },
): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Map<string, number>();
  list.forEach((p, i) => {
    if (p.deleted) return void out.set(p.id, t.deleted);
    const base = p.name?.trim() || t.fallback(i + 1);
    const key = base.toLocaleLowerCase();
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    out.set(p.id, n > 1 ? `${base} (${n})` : base);
  });
  return out;
}

/** Card, IBAN or transfer words in a description: show the safety tip (nothing is blocked). */
export function moneyRisk(text: string | null | undefined): boolean {
  if (!text) return false;
  return (
    chatRisks(text).includes('money') ||
    /(?<![\p{L}\p{N}])(card\s*(number|no)|cvv|cvc|bank\s*card|kart\s*(n[öo]mr|numara)|bank\s*kart|номер\s*карт|карт[аеуы]\s*\d)/iu.test(
      text,
    )
  );
}
