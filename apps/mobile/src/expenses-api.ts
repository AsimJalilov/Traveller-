import type { Api } from './api-core';

/**
 * Trip expense split client (`/api/v1/ledgers`, `/api/v1/expense-invites`). The server sends
 * every amount and line already formatted in the UI language (Hermes lacks az number formats).
 */
export interface LedgerParticipant {
  id: string;
  name: string;
  kind: 'user' | 'name' | 'deleted';
  isMe: boolean;
  isOwner: boolean;
  removed: boolean;
  deleted: boolean;
}

export interface LedgerTransfer {
  fromId: string;
  toId: string;
  from: string;
  to: string;
  amountCents: number;
  amount: string;
  involvesMe: boolean;
  action: 'iPaid' | 'iReceived' | 'markPaid' | null;
  /** A payment for this pair waits for confirmation: shown instead of the action. */
  pending: LedgerPending | null;
  actionLabel: string | null;
  a11y: string;
}

export interface LedgerPending {
  id: string;
  line: string;
  stale: boolean;
  canDecide: boolean;
  confirmLabel: string;
  declineLabel: string;
}

export interface LedgerExpense {
  id: string;
  payerId: string;
  payer: string;
  amountCents: number;
  currency: string;
  amount: string;
  tripAmount: string;
  converted: boolean;
  rateLine: string | null;
  category: string;
  categoryLabel: string;
  description: string | null;
  title: string;
  spentOn: string;
  date: string;
  splitMode: 'equal' | 'exact';
  canEdit: boolean;
  addedBy: string | null;
  shares: { participantId: string; name: string; amountCents: number; amount: string }[];
}

export interface Ledger {
  id: string;
  currency: string;
  currencyLocked: boolean;
  role: 'owner' | 'edit' | 'readOnly';
  writable: boolean;
  readOnly: boolean;
  locked: boolean;
  subject: { kind: 'trip' | 'plan'; id: string; title: string; dates: string; startDate: string };
  ownerName: string;
  me: {
    participantId: string;
    notify: boolean;
    balanceCents: number;
    balance: string;
    direction: 'owes' | 'owed' | 'settled';
    canLeave: boolean;
  } | null;
  summary: string;
  direction: 'owes' | 'owed' | 'settled';
  total: string;
  count: number;
  participants: LedgerParticipant[];
  transfers: LedgerTransfer[];
  allSettled: boolean;
  pending: LedgerPending[];
  balances: {
    participantId: string;
    name: string;
    isMe: boolean;
    paid: string;
    share: string;
    balanceCents: number;
    balance: string;
    direction: 'owes' | 'owed' | 'settled';
    word: string;
    removed: boolean;
    deleted: boolean;
  }[];
  expenses: LedgerExpense[];
  history: {
    id: string;
    from: string;
    to: string;
    amount: string;
    statusLabel: string;
    date: string;
    canUndo: boolean;
  }[];
  usage: {
    participants: number;
    maxParticipants: number;
    expenses: number;
    maxExpenses: number;
    premium: boolean;
    seatsLeft: number;
    inviteUsesMax: number;
    participantsFull: boolean;
    expensesFull: boolean;
  };
  shareText: string;
  today: string;
  invites: {
    id: string;
    line: string;
    status: string;
    statusLabel: string | null;
    forName: string | null;
  }[];
  rates: { currency: string; rateMicros: number }[];
}

export interface SharedLedger {
  id: string;
  kind: 'trip' | 'plan';
  subjectId: string;
  title: string;
  dates: string;
  owner: string;
  balance: string;
  direction: 'owes' | 'owed' | 'settled';
  readOnly: boolean;
}

export interface InvitePreview {
  alreadyMember: boolean;
  ledgerPath: string;
  ownerName: string;
  title: string;
  dates: string;
  memberCount: number;
  linkName: string | null;
  myName: string | null;
}

export interface ExpenseBody {
  payerId: string;
  amount: string;
  currency: string;
  category: string;
  spentOn: string;
  description: string;
  splitMode: 'equal' | 'exact';
  participantIds?: string[];
  shares?: Record<string, string>;
}

export const EXPENSE_CURRENCIES = ['AZN', 'USD', 'EUR', 'GEL', 'TRY'] as const;
export const EXPENSE_CATEGORIES = [
  'flight',
  'hotel',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
] as const;
export const INVITE_TTL_DAYS = [1, 7, 14] as const;

/** "12,5" / "12.50" → 1250 cents; null when not a positive amount with ≤ 2 decimals. */
export function amountToCents(raw: string): number | null {
  const s = raw.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents > 0 ? cents : null;
}

/** Decimal separator of the UI language (Hermes has no az number formats): "," except en. */
export const decimalSeparator = (locale: string) => (locale === 'en' ? '.' : ',');

/** 1250 → "12,50" (az, ru, tr) / "12.50" (en): the same format the server uses for amounts. */
export const centsToLocal = (cents: number, locale: string) =>
  (cents / 100).toFixed(2).replace('.', decimalSeparator(locale));

/** App route of a ledger (from a web path such as `/az/trips/t1/expenses`). */
export function ledgerAppRoute(s: { kind: 'trip' | 'plan'; id: string }) {
  return s.kind === 'trip' ? `/trips/${s.id}/expenses` : `/buddy/plans/${s.id}/expenses`;
}

export function createExpenseApi(base: Api['raw']) {
  const id = encodeURIComponent;
  const json = (method: string, body: unknown) => ({
    method,
    body: JSON.stringify(body),
    auth: true,
  });
  type L = { ledger: Ledger };
  return {
    forSubject: (s: { kind: 'trip' | 'plan'; id: string }) =>
      base<{ ledger: Ledger | null; ledgerId?: string; canStart: boolean; canJoin: boolean }>(
        `/ledgers?${s.kind === 'trip' ? 'tripId' : 'planId'}=${id(s.id)}`,
        { auth: true },
      ),
    shared: () => base<{ ledgers: SharedLedger[] }>('/ledgers?shared=1', { auth: true }),
    get: (ledgerId: string) => base<L>(`/ledgers/${id(ledgerId)}`, { auth: true }),
    start: (s: { kind: 'trip' | 'plan'; id: string }, currency: string, displayName: string) =>
      base<L>(
        '/ledgers',
        json(
          'POST',
          s.kind === 'trip'
            ? { tripId: s.id, currency, displayName }
            : { planId: s.id, currency, displayName },
        ),
      ),
    joinPlan: (ledgerId: string, displayName?: string) =>
      base<L>(`/ledgers/${id(ledgerId)}/join`, json('POST', { displayName })),
    addExpense: (ledgerId: string, body: ExpenseBody) =>
      base<L>(`/ledgers/${id(ledgerId)}/expenses`, json('POST', body)),
    updateExpense: (ledgerId: string, expenseId: string, body: ExpenseBody) =>
      base<L>(`/ledgers/${id(ledgerId)}/expenses/${id(expenseId)}`, json('PATCH', body)),
    deleteExpense: (ledgerId: string, expenseId: string) =>
      base<L>(`/ledgers/${id(ledgerId)}/expenses/${id(expenseId)}`, {
        method: 'DELETE',
        auth: true,
      }),
    settle: (ledgerId: string, t: { fromId: string; toId: string; amountCents: number }) =>
      base<L>(`/ledgers/${id(ledgerId)}/settlements`, json('POST', t)),
    decide: (ledgerId: string, settlementId: string, decision: 'confirm' | 'decline') =>
      base<L>(`/ledgers/${id(ledgerId)}/settlements/${id(settlementId)}/${decision}`, {
        method: 'POST',
        auth: true,
      }),
    undo: (ledgerId: string, settlementId: string) =>
      base<L>(`/ledgers/${id(ledgerId)}/settlements/${id(settlementId)}`, {
        method: 'DELETE',
        auth: true,
      }),
    addName: (ledgerId: string, name: string) =>
      base<L>(`/ledgers/${id(ledgerId)}/participants`, json('POST', { name })),
    removeParticipant: (ledgerId: string, participantId: string) =>
      base<L>(`/ledgers/${id(ledgerId)}/participants/${id(participantId)}`, {
        method: 'DELETE',
        auth: true,
      }),
    setNotify: (ledgerId: string, notify: boolean) =>
      base<L>(`/ledgers/${id(ledgerId)}/participants/me`, json('PATCH', { notify })),
    setCurrency: (ledgerId: string, currency: string) =>
      base<L>(`/ledgers/${id(ledgerId)}`, json('PATCH', { currency })),
    leave: (ledgerId: string) =>
      base<{ ok: true }>(`/ledgers/${id(ledgerId)}/leave`, { method: 'POST', auth: true }),
    createInvite: (
      ledgerId: string,
      body: { ttlDays: number; maxUses: number; participantId?: string | null },
    ) =>
      base<{ invite: { url: string; code: string; maxUses: number; expiresAt: string } }>(
        `/ledgers/${id(ledgerId)}/invites`,
        json('POST', body),
      ),
    revokeInvite: (ledgerId: string, inviteId: string) =>
      base<{ ok: true }>(`/ledgers/${id(ledgerId)}/invites/${id(inviteId)}`, {
        method: 'DELETE',
        auth: true,
      }),
    preview: (secret: { token?: string; code?: string }) =>
      base<{ preview: InvitePreview }>('/expense-invites/preview', json('POST', secret)),
    accept: (secret: { token?: string; code?: string }, displayName?: string) =>
      base<L>('/expense-invites/accept', json('POST', { ...secret, displayName })),
  };
}
