import 'server-only';
import {
  CachedRates,
  EXPENSE_CATEGORIES,
  EXPENSE_CURRENCIES,
  INVITE_DEFAULT_USES,
  INVITE_TTL_DAYS,
  SAME_CURRENCY_SOURCE,
  balanceDirection,
  canConfirm,
  canSettle,
  convertWithRate,
  createCurrencyRateProvider,
  formatInviteCode,
  inviteUsesAllowed,
  isExpenseCurrency,
  moneyRisk,
  participantLabels,
  pendingIsStale,
  type ConvertedAmount,
  type RateTable,
} from '@travelapp/core';
import { ExpenseError, expenseRepo, getPrisma, type LedgerContext } from '@travelapp/db';
import {
  format,
  formatDate,
  formatDateRange,
  formatExpenseAmount,
  formatExpenseRate,
  getMessages,
  plural,
  regionName,
  shareSummaryText,
  signedExpenseAmount,
  type Locale,
} from '@travelapp/i18n';

// ---------- Rates for the expense date ----------

const g = globalThis as unknown as {
  __expenseRates?: CachedRates;
  __expenseRatesByDay?: Map<string, { table: RateTable; at: number }>;
};

/**
 * The rate table for an expense date (CBAR keeps history; the mock in dev). A failing provider
 * falls back to the last cached table, whose own date and source are then stored and shown.
 */
async function ratesFor(date: string): Promise<RateTable | null> {
  const byDay = (g.__expenseRatesByDay ??= new Map());
  const hit = byDay.get(date);
  if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.table;
  const provider = createCurrencyRateProvider(process.env);
  try {
    const table = await provider.rates(date);
    if (byDay.size > 400) byDay.clear();
    byDay.set(date, { table, at: Date.now() });
    return table;
  } catch (e) {
    console.warn('[expenses] rates for', date, 'failed:', e instanceof Error ? e.message : e);
    g.__expenseRates ??= new CachedRates(provider);
    return g.__expenseRates.get().catch(() => null);
  }
}

/** Converts once at save time; null when no rate is known (the expense is refused, never 1:1). */
export const convertExpense: expenseRepo.ConvertFn = async (amount, currency, to, date) => {
  if (currency === to)
    return {
      tripAmountCents: amount,
      rateMicros: 1_000_000,
      rateDate: date,
      rateSource: SAME_CURRENCY_SOURCE,
    };
  const table = await ratesFor(date);
  return table ? convertWithRate(amount, currency, to, table) : null;
};

/** Live preview rates for the add-expense form (1 unit of each currency in the trip currency). */
export async function previewRates(
  tripCurrency: string,
  date: string,
): Promise<{ currency: string; rateMicros: number; rateDate: string; rateSource: string }[]> {
  const out = [];
  for (const c of EXPENSE_CURRENCIES) {
    if (c === tripCurrency) continue;
    const r: ConvertedAmount | null = await convertExpense(1_000_000, c, tripCurrency, date);
    if (r) out.push({ currency: c, ...r });
  }
  return out;
}

// ---------- View (no user ids, e-mails or phones: participant ids and names only) ----------

export function ledgerTitle(locale: Locale, s: LedgerContext['subject']) {
  const country = regionName(locale, s.destinationCode);
  return s.city ? `${s.city}, ${country}` : country;
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function rateSourceLabel(locale: Locale, source: string) {
  const t = getMessages(locale).expenses;
  if (source === 'mock') return t.rateMock;
  return source.toUpperCase();
}

export function rateLine(
  locale: Locale,
  e: { currency: string; rateMicros: number; rateDate: string; rateSource: string },
  tripCurrency: string,
) {
  if (e.currency === tripCurrency || e.rateSource === SAME_CURRENCY_SOURCE) return null;
  return format(getMessages(locale).expenses.rateLine, {
    from: e.currency,
    rate: formatExpenseRate(locale, e.rateMicros),
    to: tripCurrency,
    source: rateSourceLabel(locale, e.rateSource),
    date: formatDate(locale, day(e.rateDate), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
  });
}

/** Everything a ledger screen shows (web pages, `/api/v1/ledgers/:id` and the mobile app). */
export function ledgerView(
  ctx: LedgerContext,
  locale: Locale,
  usage: Awaited<ReturnType<typeof expenseRepo.ledgerUsage>>,
  now = new Date(),
) {
  const t = getMessages(locale).expenses;
  const cur = ctx.currency;
  const money = (c: number) => formatExpenseAmount(locale, c, cur);
  const labels = participantLabels(
    ctx.participants.map((p) => ({ id: p.id, name: p.name, deleted: p.deleted })),
    { deleted: t.deletedMember, fallback: (n) => format(t.memberFallback, { n }) },
  );
  const name = (id: string) => labels.get(id) ?? '';
  const meId = ctx.me?.id ?? null;
  const isMe = (id: string) => id === meId;
  const shown = (id: string) => (isMe(id) ? t.you : name(id));
  const ownerPid = ctx.participants.find((p) => p.isOwner)?.id ?? null;
  const myBalance = ctx.balances.find((b) => b.participantId === meId)?.balance ?? 0;
  const total = ctx.expenses.reduce((a, e) => a + e.tripAmountCents, 0);
  const title = ledgerTitle(locale, ctx.subject);

  // The viewer's summary: one line in their own terms.
  const mine = ctx.transfers.filter((x) => x.fromId === meId || x.toId === meId);
  const dir = balanceDirection(myBalance);
  let summary: string;
  if (dir === 'settled' || !meId) summary = t.settledUp;
  else if (mine.length === 1 && mine[0]) {
    const x = mine[0];
    summary =
      dir === 'owes'
        ? format(t.youOwe, { name: name(x.toId), amount: money(x.amount) })
        : format(t.owesYou, { name: name(x.fromId), amount: money(x.amount) });
  } else
    summary = format(dir === 'owes' ? t.youOweMany : t.owedMany, {
      amount: money(Math.abs(myBalance)),
    });

  const pending = ctx.settlements.filter((s) => s.status === 'pending');
  const pendingView = pending.map((s) => {
    const amount = money(s.tripAmountCents);
    const decide = ctx.writable && canConfirm(ctx.actor, s);
    return {
      id: s.id,
      fromId: s.fromId,
      toId: s.toId,
      from: shown(s.fromId),
      to: shown(s.toId),
      amountCents: s.tripAmountCents,
      amount,
      line: format(t.pendingLine, { from: shown(s.fromId), to: shown(s.toId), amount }),
      stale: pendingIsStale(s.createdAt, now),
      canDecide: decide,
      confirmLabel: format(t.iReceivedA11y, { name: name(s.fromId), amount }),
      declineLabel: format(t.notReceivedA11y, { name: name(s.fromId), amount }),
    };
  });

  // A suggested transfer with a payment waiting for confirmation shows that pending row
  // instead of "Ödədim" / "Aldım" (no second mark for the same pair).
  const pendingFor = (fromId: string, toId: string) =>
    pendingView.find((p) => p.fromId === fromId && p.toId === toId) ?? null;
  const transfers = ctx.transfers
    .map((x) => {
      const waiting = pendingFor(x.fromId, x.toId);
      const verdict = canSettle(ctx.actor, x);
      const action = !ctx.writable
        ? null
        : x.fromId === meId
          ? ('iPaid' as const)
          : x.toId === meId
            ? ('iReceived' as const)
            : ctx.access === 'owner'
              ? ('markPaid' as const)
              : null;
      const amount = money(x.amount);
      const counterpart = x.fromId === meId ? name(x.toId) : name(x.fromId);
      return {
        fromId: x.fromId,
        toId: x.toId,
        from: shown(x.fromId),
        to: shown(x.toId),
        amountCents: x.amount,
        amount,
        involvesMe: x.fromId === meId || x.toId === meId,
        action: verdict === 'none' || waiting ? null : action,
        pending: waiting,
        actionLabel:
          action === 'iPaid'
            ? format(t.iPaidA11y, { name: counterpart, amount })
            : action === 'iReceived'
              ? format(t.iReceivedA11y, { name: counterpart, amount })
              : action === 'markPaid'
                ? format(t.markPaidA11y, { from: name(x.fromId), to: name(x.toId), amount })
                : null,
        a11y: format(t.owesA11y, { from: name(x.fromId), to: name(x.toId), amount }),
      };
    })
    .sort((a, b) => Number(b.involvesMe) - Number(a.involvesMe));

  const byId = new Map(ctx.participants.map((p) => [p.id, p]));
  const participants = ctx.participants.map((p) => ({
    id: p.id,
    name: name(p.id),
    kind: p.deleted ? ('deleted' as const) : p.kind,
    isMe: isMe(p.id),
    isOwner: p.isOwner,
    removed: p.removed,
    deleted: p.deleted,
  }));

  const expenses = ctx.expenses.map((e) => {
    const canEdit = expenseRepo.mayEditExpense(ctx, e);
    const payer = byId.get(e.payerId);
    const creator = e.createdById
      ? ctx.participants.find((p) => p.userId === e.createdById)
      : undefined;
    return {
      id: e.id,
      payerId: e.payerId,
      payer: shown(e.payerId),
      amountCents: e.amountCents,
      currency: e.currency,
      amount: formatExpenseAmount(locale, e.amountCents, e.currency),
      tripAmountCents: e.tripAmountCents,
      tripAmount: money(e.tripAmountCents),
      converted: e.currency !== cur,
      rateLine: rateLine(locale, e, cur),
      rateMicros: e.rateMicros,
      rateDate: e.rateDate,
      rateSource: e.rateSource,
      category: e.category,
      categoryLabel: (t.category as Record<string, string>)[e.category] ?? t.category.other,
      // Descriptions of a deleted member's expenses are erased ("—").
      description: payer?.deleted && !e.description ? null : e.description,
      title:
        e.description ?? (t.category as Record<string, string>)[e.category] ?? t.category.other,
      spentOn: e.spentOn,
      date: formatDate(locale, day(e.spentOn), { day: 'numeric', month: 'long', year: 'numeric' }),
      splitMode: e.splitMode,
      mine: isMe(e.payerId) || e.shares.some((s) => isMe(s.participantId)),
      canEdit,
      addedBy: creator ? shown(creator.id) : null,
      shares: e.shares.map((s) => ({
        participantId: s.participantId,
        name: shown(s.participantId),
        amountCents: s.tripAmountCents,
        amount: money(s.tripAmountCents),
      })),
    };
  });

  const history = ctx.settlements
    .filter((s) => s.status !== 'pending')
    .map((s) => ({
      id: s.id,
      from: shown(s.fromId),
      to: shown(s.toId),
      amount: money(s.tripAmountCents),
      amountCents: s.tripAmountCents,
      status: s.status as 'confirmed' | 'declined',
      statusLabel: s.status === 'confirmed' ? t.statusConfirmed : t.statusDeclined,
      date: formatDate(locale, day(s.settledOn), { day: 'numeric', month: 'short' }),
      canUndo: ctx.writable && canConfirm(ctx.actor, s),
    }));

  const balances = ctx.balances.map((b) => {
    const d = balanceDirection(b.balance);
    return {
      participantId: b.participantId,
      name: name(b.participantId),
      isMe: isMe(b.participantId),
      paid: money(b.paid),
      share: money(b.share),
      balanceCents: b.balance,
      balance: money(Math.abs(b.balance)),
      direction: d,
      word: d === 'owed' ? t.balanceOwed : d === 'owes' ? t.balanceOwes : t.balanceZero,
      removed: byId.get(b.participantId)?.removed ?? false,
      deleted: byId.get(b.participantId)?.deleted ?? false,
    };
  });

  const shareText = shareSummaryText(locale, {
    trip: title,
    currency: cur,
    totalCents: total,
    count: ctx.expenses.length,
    transfers: ctx.transfers.map((x) => ({
      from: name(x.fromId),
      to: name(x.toId),
      amount: x.amount,
    })),
  });

  const seatsLeft = Math.max(0, usage.maxParticipants - usage.participants);
  return {
    id: ctx.id,
    currency: cur,
    currencyLocked: ctx.expenses.length > 0,
    role: ctx.access,
    writable: ctx.writable,
    readOnly: !ctx.writable,
    locked: ctx.locked,
    subject: {
      kind: ctx.subject.kind,
      id: ctx.subject.id,
      title,
      dates: formatDateRange(locale, day(ctx.subject.startDate), day(ctx.subject.endDate)),
      startDate: ctx.subject.startDate,
      endDate: ctx.subject.endDate,
    },
    ownerName: ctx.ownerName?.trim() || t.notify.someone,
    me: meId
      ? {
          participantId: meId,
          notify: ctx.me?.notify ?? true,
          balanceCents: myBalance,
          balance: signedExpenseAmount(locale, myBalance, cur),
          direction: dir,
          canLeave: ctx.access !== 'owner' && myBalance === 0 && !ctx.me?.removed,
        }
      : null,
    summary,
    direction: dir,
    totalCents: total,
    total: format(t.total, {
      total: money(total),
      count: plural(locale, t.expensesCount, ctx.expenses.length),
    }),
    count: ctx.expenses.length,
    participants,
    transfers,
    allSettled: ctx.transfers.length === 0,
    // Pending payments that are not shown on a transfer row (e.g. partial amounts).
    pending: pendingView.filter(
      (p) => !ctx.transfers.some((x) => x.fromId === p.fromId && x.toId === p.toId),
    ),
    balances,
    expenses,
    history,
    usage: {
      ...usage,
      seatsLeft,
      inviteUsesMax: inviteUsesAllowed(seatsLeft),
      participantsFull: seatsLeft === 0,
      expensesFull: usage.expenses >= usage.maxExpenses,
    },
    ownerParticipantId: ownerPid,
    shareText,
    today: now.toISOString().slice(0, 10),
  };
}
export type LedgerView = ReturnType<typeof ledgerView>;

/** Ledger + usage for the viewer, as a view; null when they are not a member (404). */
export async function loadLedgerView(ledgerId: string, userId: string, locale: Locale) {
  const db = getPrisma();
  const ctx = await expenseRepo.getLedger(db, ledgerId, userId);
  if (!ctx) return null;
  return ledgerView(ctx, locale, await expenseRepo.ledgerUsage(db, ctx));
}

/** The small "Xərclər" card on the trip and plan pages. */
export function ledgerCard(ctx: LedgerContext | null, locale: Locale) {
  if (!ctx) return null;
  const t = getMessages(locale).expenses;
  const balance = expenseRepo.myBalance(ctx);
  const total = expenseRepo.ledgerTotal(ctx);
  return {
    id: ctx.id,
    currency: ctx.currency,
    total: format(t.total, {
      total: formatExpenseAmount(locale, total, ctx.currency),
      count: plural(locale, t.expensesCount, ctx.expenses.length),
    }),
    balanceCents: balance,
    balance:
      balance === 0
        ? t.card.settled
        : format(t.card.yourBalance, {
            balance: signedExpenseAmount(locale, balance, ctx.currency),
          }),
    direction: balanceDirection(balance),
  };
}

/** "Paylaşılan xərclər": ledgers the user joined (not owned). */
export async function sharedLedgerList(userId: string, locale: Locale) {
  const t = getMessages(locale).expenses;
  const rows = await expenseRepo.sharedLedgers(getPrisma(), userId);
  return rows.map((ctx) => {
    const card = ledgerCard(ctx, locale);
    return {
      id: ctx.id,
      kind: ctx.subject.kind,
      subjectId: ctx.subject.id,
      title: ledgerTitle(locale, ctx.subject),
      dates: formatDateRange(locale, day(ctx.subject.startDate), day(ctx.subject.endDate)),
      owner: format(t.shared.owner, { name: ctx.ownerName?.trim() || t.notify.someone }),
      balance: card?.balance ?? '',
      balanceCents: card?.balanceCents ?? 0,
      direction: card?.direction ?? 'settled',
      readOnly: !ctx.writable,
    };
  });
}

/** Path of the ledger page for its trip / plan. */
export const ledgerPath = (locale: string, s: { kind: string; id: string }) =>
  s.kind === 'trip'
    ? `/${locale}/trips/${s.id}/expenses`
    : `/${locale}/buddy/plans/${s.id}/expenses`;

/** Error code → message in the UI language. */
export function expenseErrorText(locale: Locale, code: string) {
  const e = getMessages(locale).expenses.errors as Record<string, string>;
  return e[code] ?? e.generic ?? '';
}

export function limitText(locale: Locale, e: ExpenseError) {
  const t = getMessages(locale).expenses;
  if (e.code === 'expense_limit') return format(t.limitExpenses, { n: e.extra.limit ?? 0 });
  if (e.code === 'participant_limit')
    return format(e.extra.premium ? t.limitParticipantsPremium : t.limitParticipants, {
      n: e.extra.limit ?? 0,
    });
  return expenseErrorText(locale, e.code);
}

export const FORM_CONFIG = {
  currencies: EXPENSE_CURRENCIES,
  categories: EXPENSE_CATEGORIES,
  ttlDays: INVITE_TTL_DAYS,
  defaultUses: INVITE_DEFAULT_USES,
};

export { formatInviteCode, isExpenseCurrency, moneyRisk };

// ---------- Invite preview (join pages, API) ----------

export type InvitePreview =
  | {
      ok: true;
      alreadyMember: boolean;
      ledgerPath: string;
      ownerName: string;
      title: string;
      dates: string;
      memberCount: number;
      linkName: string | null;
      myName: string | null;
    }
  | { ok: false; code: string; message: string };

/** What the join page shows; "invite_invalid" for any unusable invite (no reason leaked). */
export async function previewFor(
  locale: Locale,
  userId: string,
  secret: { token?: string; code?: string },
): Promise<InvitePreview> {
  try {
    const p = await expenseRepo.previewInvite(getPrisma(), userId, secret);
    return {
      ok: true,
      alreadyMember: p.alreadyMember,
      ledgerPath: ledgerPath(locale, p.subject),
      ownerName: p.ownerName?.trim() || getMessages(locale).expenses.notify.someone,
      title: ledgerTitle(locale, p.subject),
      dates: formatDateRange(locale, day(p.subject.startDate), day(p.subject.endDate)),
      memberCount: p.memberCount,
      linkName: p.linkName,
      myName: p.myName,
    };
  } catch (e) {
    const code = e instanceof ExpenseError ? e.code : 'generic';
    const t = getMessages(locale).expenses;
    return {
      ok: false,
      code,
      message: code === 'invite_invalid' ? t.inviteInvalid : expenseErrorText(locale, code),
    };
  }
}

/** Owner's active invites ("7 gün · 2 / 5 istifadə · 2 yan qədər"); empty for members. */
export async function inviteList(ctx: LedgerContext, userId: string, locale: Locale) {
  if (ctx.access !== 'owner') return [];
  const t = getMessages(locale).expenses;
  const rows = await expenseRepo.listInvites(getPrisma(), ctx.id, userId);
  const names = participantLabels(
    ctx.participants.map((p) => ({ id: p.id, name: p.name, deleted: p.deleted })),
    { deleted: t.deletedMember, fallback: (n) => format(t.memberFallback, { n }) },
  );
  return rows.map((r) => {
    const days = Math.max(
      1,
      Math.round((r.expiresAt.getTime() - r.createdAt.getTime()) / 86_400_000),
    );
    return {
      id: r.id,
      forName: r.participantId ? (names.get(r.participantId) ?? null) : null,
      status: r.status,
      statusLabel:
        r.status === 'expired' ? t.invite.expired : r.status === 'usedUp' ? t.invite.usedUp : null,
      line: format(t.invite.row, {
        ttl: plural(locale, t.invite.ttl, days),
        used: r.uses,
        max: r.maxUses,
        date: formatDate(locale, r.expiresAt, { day: 'numeric', month: 'short' }),
      }),
      uses: r.uses,
      maxUses: r.maxUses,
      expiresAt: r.expiresAt.toISOString(),
    };
  });
}
export type InviteRow = Awaited<ReturnType<typeof inviteList>>[number];
