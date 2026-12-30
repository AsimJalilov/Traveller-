'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  ChevronDown,
  Info,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Undo2,
  Share2,
  UserX,
  UserPlus,
  X,
} from 'lucide-react';
import { EXPENSE_CURRENCIES } from '@travelapp/core';
import { format, type Locale } from '@travelapp/i18n';
import { Switch } from '@/components/trips/trip-controls';
import {
  addNameAction,
  decideSettlementAction,
  deleteExpenseAction,
  leaveLedgerAction,
  removeParticipantAction,
  setCurrencyAction,
  setNotifyAction,
  settleAction,
  undoSettlementAction,
} from '@/app/[locale]/expenses/actions';
import type { InviteRow, LedgerView } from '@/lib/expenses';
import { ExpenseForm, type PreviewRate } from './expense-form';
import { InvitePanel } from './invite-panel';
import {
  Confirm,
  ErrorText,
  Sheet,
  ToastText,
  btn,
  copyText,
  input,
  useExpenseAction,
  type ExpenseT,
} from './expense-ui';

const card = 'rounded-[1.75rem] bg-white p-5 shadow-soft ring-1 ring-ink-100 sm:p-6';

type Expense = LedgerView['expenses'][number];

/** "Xərclər" screen: who owes whom first, then balances, expenses, settle-ups and members. */
export function Ledger({
  locale,
  t,
  view,
  rates,
  invites,
  premiumHref,
  initialToast,
}: {
  locale: Locale;
  t: ExpenseT;
  view: LedgerView;
  rates: PreviewRate[];
  invites: InviteRow[];
  premiumHref: string;
  initialToast: string | null;
}) {
  const act = useExpenseAction();
  const [toast, setToast] = useState<string | null>(initialToast);
  const showToast = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(null), 4000);
  };
  const [form, setForm] = useState<{ open: boolean; expense?: Expense; key: number }>({
    open: false,
    key: 0,
  });
  const [detail, setDetail] = useState<Expense | null>(null);
  const [invite, setInvite] = useState<{ id: string; name: string } | null | 'general'>(null);
  const [confirm, setConfirm] = useState<
    | null
    | { kind: 'delete'; id: string }
    | { kind: 'undo'; id: string }
    | { kind: 'remove'; id: string; name: string }
    | { kind: 'leave' }
  >(null);
  const [showAll, setShowAll] = useState(false);
  const [newName, setNewName] = useState('');
  const owner = view.role === 'owner';
  const w = view.writable;
  const usage = view.usage;
  const expenses = showAll ? view.expenses : view.expenses.slice(0, 20);
  const run = (fn: Parameters<typeof act.run>[0], ok?: string, after?: () => void) =>
    act.run(fn, undefined, () => {
      if (ok) showToast(ok);
      after?.();
    });

  const settle = (x: LedgerView['transfers'][number]) =>
    act.run(
      () =>
        settleAction(locale, view.id, {
          fromId: x.fromId,
          toId: x.toId,
          amountCents: x.amountCents,
        }),
      (r) => (r.status === 'pending' ? t.toast.pending : t.toast.settled),
    );

  /** Pending payment: Clock pill "Təsdiq gözləyir"; the receiver (or owner) gets Aldım / Almamışam. */
  const pendingControls = (p: LedgerView['pending'][number]) => (
    <span className="flex w-full flex-wrap items-center gap-2" data-testid="pending">
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
        <Clock aria-hidden className="size-3.5" /> {p.stale ? t.pendingStale : t.pending}
      </span>
      {p.canDecide && (
        <span className="ml-auto flex gap-2">
          <button
            type="button"
            className={btn.primary}
            aria-label={p.confirmLabel}
            disabled={act.pending}
            onClick={() =>
              run(() => decideSettlementAction(locale, view.id, p.id, 'confirm'), t.toast.settled)
            }
          >
            <Check aria-hidden className="size-4" /> {t.iReceived}
          </button>
          <button
            type="button"
            className={btn.secondary}
            aria-label={p.declineLabel}
            disabled={act.pending}
            onClick={() =>
              run(() => decideSettlementAction(locale, view.id, p.id, 'decline'), t.toast.declined)
            }
          >
            <X aria-hidden className="size-4" /> {t.notReceived}
          </button>
        </span>
      )}
    </span>
  );

  return (
    <div className="space-y-6">
      <ToastText text={toast ?? act.toast} />
      {view.locked && (
        <p className="flex items-start gap-2 rounded-2xl bg-ink-100 px-4 py-3 text-sm text-ink-700">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0" /> {t.locked}
        </p>
      )}
      {!view.locked && view.readOnly && (
        <p className="flex items-start gap-2 rounded-2xl bg-ink-100 px-4 py-3 text-sm text-ink-700">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0" /> {t.readOnly}
        </p>
      )}
      <ErrorText text={act.error} />

      <div className="space-y-6 lg:grid lg:grid-cols-[26rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        {/* Left on desktop: summary, who owes whom, balances */}
        <div className="space-y-6 lg:sticky lg:top-6">
          {/* 1. Summary + who owes whom */}
          <section className={card} aria-labelledby="who-owes">
            <p className="text-sm font-semibold text-ink-500">{t.summary}</p>
            <p
              className={`mt-1 text-2xl font-extrabold tracking-tight ${view.direction === 'owes' ? 'text-rose-700' : view.direction === 'owed' ? 'text-emerald-700' : 'text-ink-900'}`}
              data-testid="my-summary"
            >
              {view.summary}
            </p>
            <p className="mt-1 text-sm text-ink-500 tabular-nums">{view.total}</p>

            <h2 id="who-owes" className="mt-6 text-lg font-bold">
              {t.whoOwes}
            </h2>
            {view.count === 0 ? (
              <div
                className="mt-3 rounded-2xl bg-ink-50 px-4 py-6 text-center"
                data-testid="ledger-empty"
              >
                <p className="font-semibold">{t.empty}</p>
                <p className="mt-1 text-sm text-ink-500">{t.emptyHint}</p>
              </div>
            ) : view.allSettled ? (
              <p className="mt-2 flex items-center gap-2 text-ink-700" data-testid="all-settled">
                <Check aria-hidden className="size-5 text-emerald-600" /> {t.allSettled}
              </p>
            ) : (
              <ul className="mt-3 space-y-2" data-testid="transfers">
                {view.transfers.map((x) => (
                  <li
                    key={`${x.fromId}-${x.toId}`}
                    className={`flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 ring-1 ${x.pending ? 'bg-amber-50 ring-amber-200' : x.involvesMe ? 'bg-brand-50 ring-brand-200' : 'bg-white ring-ink-100'}`}
                  >
                    <span
                      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 font-semibold"
                      aria-label={x.a11y}
                    >
                      <span>{x.from}</span>
                      <ArrowRight aria-hidden className="size-4 text-ink-500" />
                      <span>{x.to}</span>
                      <span className="ml-auto tabular-nums" data-testid="transfer-amount">
                        {x.amount}
                      </span>
                    </span>
                    {x.pending
                      ? pendingControls(x.pending)
                      : x.action &&
                        x.actionLabel && (
                          <button
                            type="button"
                            className={x.action === 'iPaid' ? btn.primary : btn.secondary}
                            aria-label={x.actionLabel}
                            disabled={act.pending}
                            onClick={() => settle(x)}
                          >
                            {x.action === 'iPaid'
                              ? t.iPaid
                              : x.action === 'iReceived'
                                ? t.iReceived
                                : t.markPaid}
                          </button>
                        )}
                  </li>
                ))}
              </ul>
            )}

            {view.pending.length > 0 && (
              <div className="mt-5">
                <h3 className="text-sm font-bold text-ink-900">{t.pendingTitle}</h3>
                <ul className="mt-2 space-y-2">
                  {view.pending.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200"
                    >
                      <span className="min-w-0 flex-1 text-sm font-semibold tabular-nums">
                        {p.line}
                      </span>
                      {pendingControls(p)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-5 flex items-start gap-2 text-sm text-ink-500">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" /> {t.noMoney}
            </p>
          </section>

          {/* Add expense */}
          {w &&
            (usage.expensesFull ? (
              <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
                <p className="font-semibold">
                  {format(t.limitCounter, { used: usage.expenses, max: usage.maxExpenses })}
                </p>
                <p>{format(t.limitExpenses, { n: usage.maxExpenses })}</p>
                {owner && !usage.premium && (
                  <Link
                    href={premiumHref}
                    className="mt-1 inline-flex min-h-11 items-center font-semibold underline"
                  >
                    {t.seePremium}
                  </Link>
                )}
              </div>
            ) : (
              <div className="sticky bottom-20 z-10 sm:static">
                <button
                  type="button"
                  className={`${btn.primary} w-full shadow-lift sm:w-auto sm:shadow-none`}
                  onClick={() => setForm({ open: true, key: form.key + 1 })}
                >
                  <Plus aria-hidden className="size-5" /> {t.add}
                </button>
              </div>
            ))}

          {/* 2. Balances */}
          <section className={card} aria-labelledby="balances">
            <h2 id="balances" className="text-lg font-bold">
              {t.balancesTitle}
            </h2>
            {/* Phone: stacked rows (name, amount and the word, never colour alone) */}
            <dl className="mt-3 divide-y divide-ink-100 sm:hidden" data-testid="balances-phone">
              {view.balances.map((b) => (
                <div
                  key={b.participantId}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5"
                >
                  <dt
                    className={`min-w-0 flex-1 font-semibold ${b.deleted ? 'italic text-ink-500' : ''}`}
                  >
                    {b.deleted && <UserX aria-hidden className="mr-1 inline size-4 align-[-2px]" />}
                    {b.name}
                    {b.isMe && (
                      <span className="ml-1 font-normal text-ink-500">{`(${t.you})`}</span>
                    )}
                    {b.removed && !b.deleted && (
                      <span className="ml-1 font-normal text-ink-500">{t.removedMember}</span>
                    )}
                  </dt>
                  <dd
                    className={`text-right font-semibold whitespace-nowrap tabular-nums ${b.direction === 'owes' ? 'text-rose-700' : b.direction === 'owed' ? 'text-emerald-700' : ''}`}
                  >
                    {b.direction === 'settled' ? b.balance : `${b.balance} · ${b.word}`}
                  </dd>
                  <dd className="w-full text-xs text-ink-500 tabular-nums">
                    {`${t.colPaid}: ${b.paid} · ${t.colShare}: ${b.share}`}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 hidden sm:block">
              <table className="w-full text-sm tabular-nums">
                <caption className="sr-only">{t.balancesTitle}</caption>
                <thead>
                  <tr className="text-left text-ink-500">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      {t.colName}
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">
                      {t.colPaid}
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">
                      {t.colShare}
                    </th>
                    <th scope="col" className="py-2 text-right font-semibold">
                      {t.colBalance}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100" data-testid="balances">
                  {view.balances.map((b) => (
                    <tr key={b.participantId}>
                      <th
                        scope="row"
                        className={`py-2.5 pr-3 text-left font-semibold ${b.deleted ? 'italic text-ink-500' : ''}`}
                      >
                        {b.deleted && (
                          <UserX aria-hidden className="mr-1 inline size-4 align-[-2px]" />
                        )}
                        {b.name}
                        {b.isMe && (
                          <span className="ml-1 font-normal text-ink-500">{`(${t.you})`}</span>
                        )}
                        {b.removed && !b.deleted && (
                          <span className="ml-1 font-normal text-ink-500">{t.removedMember}</span>
                        )}
                      </th>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{b.paid}</td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{b.share}</td>
                      <td
                        className={`py-2.5 text-right font-semibold whitespace-nowrap ${b.direction === 'owes' ? 'text-rose-700' : b.direction === 'owed' ? 'text-emerald-700' : ''}`}
                      >
                        {b.direction === 'settled' ? b.balance : `${b.balance} · ${b.word}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        {/* Right on desktop: expenses, history, members, settings */}
        <div className="space-y-6">
          {/* 3. Expenses (the empty state is in the "who owes whom" card) */}
          {view.expenses.length > 0 && (
            <section className={card} aria-labelledby="expense-list">
              <h2 id="expense-list" className="text-lg font-bold">
                {t.listTitle}
              </h2>
              <ul className="mt-3 divide-y divide-ink-100" data-testid="expenses">
                {expenses.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setDetail(e)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-ink-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{e.title}</span>
                        <span className="block text-sm text-ink-500">
                          {e.categoryLabel} · {format(t.paidByName, { name: e.payer })} · {e.date}
                        </span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block font-semibold">{e.amount}</span>
                        {e.converted && (
                          <span className="block text-xs text-ink-500">{`≈ ${e.tripAmount}`}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!showAll && view.expenses.length > 20 && (
                <button
                  type="button"
                  className={`${btn.ghost} mt-2`}
                  onClick={() => setShowAll(true)}
                >
                  <ChevronDown aria-hidden className="size-4" /> {t.showMore}
                </button>
              )}
            </section>
          )}

          {/* 4. Settle-up history */}
          {view.history.length > 0 && (
            <section className={card} aria-labelledby="history">
              <h2 id="history" className="text-lg font-bold">
                {t.historyTitle}
              </h2>
              <ul className="mt-3 divide-y divide-ink-100" data-testid="history">
                {view.history.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-semibold tabular-nums">
                        {`${h.from} → ${h.to} · ${h.amount}`}
                      </span>
                      <span className="block text-ink-500">
                        {h.statusLabel} · {h.date}
                      </span>
                    </span>
                    {h.canUndo && (
                      <button
                        type="button"
                        className={btn.ghost}
                        onClick={() => setConfirm({ kind: 'undo', id: h.id })}
                      >
                        <Undo2 aria-hidden className="size-4" /> {t.undo}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 5. Members */}
          <section className={card} aria-labelledby="members">
            <div className="flex items-center justify-between gap-2">
              <h2 id="members" className="text-lg font-bold">
                {t.members.title}
              </h2>
              {owner && w && !usage.participantsFull && (
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => setInvite('general')}
                >
                  <UserPlus aria-hidden className="size-4" /> {t.invite.button}
                </button>
              )}
            </div>
            <p className="mt-1 text-sm text-ink-500 tabular-nums">
              {`${usage.participants} / ${usage.maxParticipants}`}
            </p>
            <ul className="mt-2 divide-y divide-ink-100" data-testid="members">
              {view.participants.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className={`font-semibold ${p.deleted ? 'italic text-ink-500' : ''}`}>
                      {p.deleted && (
                        <UserX aria-hidden className="mr-1 inline size-4 align-[-2px]" />
                      )}
                      {p.name}
                    </span>
                    {p.isMe && <span className="ml-1 text-ink-500">{`(${t.you})`}</span>}
                    <span className="block text-sm text-ink-500">
                      {p.isOwner
                        ? t.members.owner
                        : p.removed
                          ? t.removedMember
                          : p.kind === 'name'
                            ? t.members.plainName
                            : ''}
                    </span>
                  </span>
                  {owner && w && p.kind === 'name' && !p.removed && (
                    <button
                      type="button"
                      className={btn.ghost}
                      onClick={() => setInvite({ id: p.id, name: p.name })}
                    >
                      {t.members.link}
                    </button>
                  )}
                  {owner && w && !p.isOwner && !p.removed && (
                    <button
                      type="button"
                      className={btn.ghost}
                      aria-label={`${t.members.remove}: ${p.name}`}
                      onClick={() => setConfirm({ kind: 'remove', id: p.id, name: p.name })}
                    >
                      <Trash2 aria-hidden className="size-4" /> {t.members.remove}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {view.participants.length === 1 && owner && (
              <p className="mt-2 text-sm text-ink-500">{t.members.onlyOwner}</p>
            )}
            {owner && w && (
              <form
                className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () => addNameAction(locale, view.id, newName),
                    t.toast.member,
                    () => setNewName(''),
                  );
                }}
              >
                <label className="block flex-1 text-sm font-semibold text-ink-700">
                  {t.members.addNameLabel}
                  <input
                    className={input}
                    value={newName}
                    maxLength={40}
                    onChange={(e) => setNewName(e.target.value)}
                    aria-describedby="add-name-hint"
                  />
                </label>
                <button
                  type="submit"
                  className={btn.secondary}
                  disabled={act.pending || usage.participantsFull}
                >
                  <Plus aria-hidden className="size-4" /> {t.members.addName}
                </button>
              </form>
            )}
            {owner && w && (
              <p id="add-name-hint" className="mt-1 text-sm text-ink-500">
                {t.members.addNameHint}
              </p>
            )}
            {owner && usage.participantsFull && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
                {format(usage.premium ? t.limitParticipantsPremium : t.limitParticipants, {
                  n: usage.maxParticipants,
                })}{' '}
                {!usage.premium && (
                  <Link href={premiumHref} className="font-semibold underline">
                    {t.seePremium}
                  </Link>
                )}
              </p>
            )}
          </section>

          {/* 6. Settings */}
          <section className={card} aria-label={t.menu}>
            {owner && w && !view.currencyLocked && (
              <label className="mb-4 block text-sm font-semibold text-ink-700">
                {t.start.currency}
                <select
                  className={input}
                  value={view.currency}
                  onChange={(e) => run(() => setCurrencyAction(locale, view.id, e.target.value))}
                >
                  {EXPENSE_CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
            {owner && view.currencyLocked && (
              <p className="mb-3 text-sm text-ink-500">
                {t.start.currency}: <strong>{view.currency}</strong> · {t.currencyLocked}
              </p>
            )}
            {view.me && (
              <Switch
                id="ledger-notify"
                checked={view.me.notify}
                label={t.notifySwitch}
                description={t.notifyHint}
                disabled={act.pending}
                onChange={(v) => run(() => setNotifyAction(locale, view.id, v))}
              />
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={btn.secondary}
                onClick={async () => {
                  // Web Share sheet where the browser has one (phones), otherwise copy the text.
                  if (typeof navigator.share === 'function') {
                    await navigator.share({ text: view.shareText }).catch(() => undefined);
                    return;
                  }
                  if (await copyText(view.shareText)) showToast(t.shareCopied);
                }}
              >
                <Share2 aria-hidden className="size-4" /> {t.shareText}
              </button>
              {!owner && view.me && !view.readOnly && (
                <button
                  type="button"
                  className={btn.secondary}
                  disabled={!view.me.canLeave}
                  aria-describedby={!view.me.canLeave ? 'leave-blocked' : undefined}
                  onClick={() => setConfirm({ kind: 'leave' })}
                >
                  <LogOut aria-hidden className="size-4" /> {t.leave}
                </button>
              )}
            </div>
            {!owner && view.me && !view.readOnly && !view.me.canLeave && (
              <p id="leave-blocked" className="mt-2 text-sm text-ink-500">
                {t.leaveBlocked}
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Sheets */}
      <Sheet
        open={form.open}
        onClose={() => setForm({ ...form, open: false })}
        title={form.expense ? t.form.editTitle : t.form.newTitle}
        closeLabel={t.form.cancel}
        wide
      >
        <ExpenseForm
          key={form.key}
          locale={locale}
          t={t}
          view={view}
          rates={rates}
          expense={form.expense}
          onDone={(msg, again) => {
            showToast(msg);
            if (!again) setForm({ ...form, open: false });
          }}
        />
      </Sheet>

      <Sheet
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.title ?? ''}
        closeLabel={t.detail.close}
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <p className="text-2xl font-extrabold tabular-nums">{detail.amount}</p>
            {detail.converted && (
              <p className="text-ink-700 tabular-nums">
                {t.detail.converted}: <strong>{detail.tripAmount}</strong>
              </p>
            )}
            {detail.rateLine && (
              <p className="text-ink-500" data-testid="rate-line">
                {detail.rateLine}
              </p>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-ink-500">{t.form.paidBy}</dt>
              <dd className="font-semibold">{detail.payer}</dd>
              <dt className="text-ink-500">{t.form.category}</dt>
              <dd>{detail.categoryLabel}</dd>
              <dt className="text-ink-500">{t.detail.date}</dt>
              <dd>{detail.date}</dd>
              {detail.description !== null && (
                <>
                  <dt className="text-ink-500">{t.form.note}</dt>
                  <dd>{detail.description}</dd>
                </>
              )}
            </dl>
            <div>
              <h3 className="font-bold">{t.detail.split}</h3>
              <ul className="mt-1 divide-y divide-ink-100">
                {detail.shares.map((s) => (
                  <li key={s.participantId} className="flex justify-between py-1.5 tabular-nums">
                    <span>{s.name}</span>
                    <span>{s.amount}</span>
                  </li>
                ))}
              </ul>
            </div>
            {detail.addedBy && (
              <p className="text-ink-500">{format(t.detail.addedBy, { name: detail.addedBy })}</p>
            )}
            {detail.canEdit && w ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    const e = detail;
                    setDetail(null);
                    setForm({ open: true, expense: e, key: form.key + 1 });
                  }}
                >
                  {t.detail.edit}
                </button>
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    const id = detail.id;
                    setDetail(null);
                    setConfirm({ kind: 'delete', id });
                  }}
                >
                  <Trash2 aria-hidden className="size-4" /> {t.detail.delete}
                </button>
              </div>
            ) : (
              <p className="text-ink-500">{t.detail.whoCanEdit}</p>
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={invite !== null}
        onClose={() => setInvite(null)}
        title={t.invite.title}
        closeLabel={t.detail.close}
      >
        {invite !== null && (
          <InvitePanel
            locale={locale}
            t={t}
            ledgerId={view.id}
            maxUses={usage.inviteUsesMax}
            forParticipant={invite === 'general' ? null : invite}
            invites={invites}
            onToast={showToast}
          />
        )}
      </Sheet>

      <Confirm
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={
          confirm?.kind === 'delete'
            ? t.detail.delete
            : confirm?.kind === 'undo'
              ? t.undo
              : confirm?.kind === 'remove'
                ? t.members.remove
                : t.leave
        }
        text={
          confirm?.kind === 'delete'
            ? t.detail.deleteConfirm
            : confirm?.kind === 'undo'
              ? t.undoConfirm
              : confirm?.kind === 'remove'
                ? format(t.members.removeConfirm, { name: confirm.name })
                : t.leaveConfirm
        }
        confirmLabel={
          confirm?.kind === 'delete'
            ? t.detail.delete
            : confirm?.kind === 'undo'
              ? t.undo
              : confirm?.kind === 'remove'
                ? t.members.remove
                : t.leave
        }
        cancelLabel={t.form.cancel}
        danger={confirm?.kind !== 'undo'}
        pending={act.pending}
        onConfirm={() => {
          const c = confirm;
          if (!c) return;
          const done = () => setConfirm(null);
          if (c.kind === 'delete')
            run(() => deleteExpenseAction(locale, view.id, c.id), t.toast.deleted, done);
          else if (c.kind === 'undo')
            run(() => undoSettlementAction(locale, view.id, c.id), t.toast.undone, done);
          else if (c.kind === 'remove')
            run(() => removeParticipantAction(locale, view.id, c.id), t.toast.removed, done);
          else run(() => leaveLedgerAction(locale, view.id), t.toast.left, done);
        }}
      />
    </div>
  );
}
