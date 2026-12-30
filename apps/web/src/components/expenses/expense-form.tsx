'use client';

import { useId, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CURRENCIES,
  EXPENSE_DESCRIPTION_MAX,
  centsToInput,
  moneyRisk,
  parseAmountToCents,
  splitEqual,
} from '@travelapp/core';
import {
  amountPlaceholder,
  format,
  formatExpenseAmount,
  formatExpenseRate,
  type Locale,
} from '@travelapp/i18n';
import { saveExpenseAction } from '@/app/[locale]/expenses/actions';
import type { LedgerView } from '@/lib/expenses';
import { ErrorText, Spinner, btn, input, useExpenseAction, type ExpenseT } from './expense-ui';

export interface PreviewRate {
  currency: string;
  rateMicros: number;
}

type Expense = LedgerView['expenses'][number];

/** Add / edit expense: amount + currency, payer, who shares (equal or exact), category, date, note. */
export function ExpenseForm({
  locale,
  t,
  view,
  rates,
  expense,
  onDone,
}: {
  locale: Locale;
  t: ExpenseT;
  view: LedgerView;
  rates: PreviewRate[];
  expense?: Expense;
  onDone: (toast: string, again: boolean) => void;
}) {
  const id = useId();
  const active = view.participants.filter((p) => !p.removed);
  const me = view.me?.participantId ?? active[0]?.id ?? '';
  // Edit prefill in the UI language's decimal format ("12,50" in az).
  const [amount, setAmount] = useState(
    expense
      ? centsToInput(expense.amountCents).replace('.', amountPlaceholder(locale).charAt(1))
      : '',
  );
  const [currency, setCurrency] = useState(expense?.currency ?? view.currency);
  const [payerId, setPayerId] = useState(expense?.payerId ?? me);
  const [mode, setMode] = useState<'equal' | 'exact'>(
    expense?.splitMode === 'exact' ? 'exact' : 'equal',
  );
  const [chosen, setChosen] = useState<string[]>(
    expense ? expense.shares.map((s) => s.participantId) : active.map((p) => p.id),
  );
  const [exact, setExact] = useState<Record<string, string>>({});
  const [category, setCategory] = useState(expense?.category ?? 'other');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? view.today);
  const [note, setNote] = useState(expense?.description ?? '');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { run, pending, error } = useExpenseAction();

  const cents = parseAmountToCents(amount);
  const money = (c: number, cur = currency) => formatExpenseAmount(locale, c, cur);
  const rate = rates.find((r) => r.currency === currency);
  const converted =
    cents && currency !== view.currency && rate
      ? format(t.form.converted, {
          amount: formatExpenseAmount(
            locale,
            Math.round((cents * rate.rateMicros) / 1e6),
            view.currency,
          ),
          rate: `1 ${currency} = ${formatExpenseRate(locale, rate.rateMicros)} ${view.currency}`,
        })
      : null;
  const equal = useMemo(() => (cents ? splitEqual(cents, chosen) : []), [cents, chosen]);
  const exactSum = Object.values(exact).reduce((a, v) => a + (parseAmountToCents(v) ?? 0), 0);
  const left = (cents ?? 0) - exactSum;
  const risky = moneyRisk(note);

  const submit = (again: boolean) => {
    const shares =
      mode === 'exact'
        ? Object.fromEntries(Object.entries(exact).filter(([, v]) => v.trim() !== ''))
        : undefined;
    run(
      async () => {
        const r = await saveExpenseAction(locale, view.id, expense?.id ?? null, {
          payerId,
          amount,
          currency,
          category,
          spentOn,
          description: note,
          splitMode: mode,
          participantIds: mode === 'equal' ? chosen : undefined,
          shares,
        });
        setFieldErrors(r.ok ? {} : ((r.errors as Record<string, string> | undefined) ?? {}));
        return r;
      },
      undefined,
      () => {
        if (again) {
          setAmount('');
          setNote('');
          setExact({});
        }
        onDone(expense ? t.toast.updated : t.toast.added, again);
      },
    );
  };
  const err = (k: string) => {
    const code = fieldErrors[k];
    return code ? ((t.errors as Record<string, string>)[code] ?? t.errors.invalid) : null;
  };

  const label = 'block text-sm font-semibold text-ink-700';
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 transition ${on ? 'bg-brand-600 text-on-fill ring-brand-600' : 'bg-surface text-ink-700 ring-ink-200 hover:bg-ink-50'}`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="space-y-5"
      noValidate
    >
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className={label}>
          {t.form.amount}
          <input
            className={`${input} text-xl font-bold tabular-nums`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label={format(t.form.amountA11y, { currency })}
            aria-invalid={!!err('amount')}
            placeholder={amountPlaceholder(locale)}
            data-autofocus
          />
        </label>
        <label className={label}>
          {t.form.currency}
          <select className={input} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {EXPENSE_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ErrorText text={err('amount')} />
      {converted && <p className="-mt-3 text-sm text-ink-500 tabular-nums">{converted}</p>}

      <label className={label}>
        {t.form.paidBy}
        <select className={input} value={payerId} onChange={(e) => setPayerId(e.target.value)}>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isMe ? `${p.name} (${t.you})` : p.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className={label}>{t.form.splitMode}</legend>
        <div
          className="mt-1.5 flex gap-2"
          role="radiogroup"
          onKeyDown={(e) => {
            // Arrow keys move the choice (roving tab stop), as in a native radio group.
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            const next = mode === 'equal' ? 'exact' : 'equal';
            setMode(next);
            e.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
          }}
        >
          {(['equal', 'exact'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              data-mode={m}
              aria-checked={mode === m}
              tabIndex={mode === m ? 0 : -1}
              className={chip(mode === m)}
              onClick={() => setMode(m)}
            >
              {m === 'equal' ? t.form.splitEqual : t.form.splitExact}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <div className="flex items-center justify-between gap-2">
          <legend className={label}>{t.form.splitAmong}</legend>
          {mode === 'equal' && (
            <button
              type="button"
              className={btn.ghost}
              onClick={() =>
                setChosen(chosen.length === active.length ? [] : active.map((p) => p.id))
              }
            >
              {chosen.length === active.length ? t.form.none : t.form.all}
            </button>
          )}
        </div>
        <ul className="mt-1 divide-y divide-ink-100 rounded-2xl ring-1 ring-ink-100">
          {active.map((p) => {
            const share = equal.find((s) => s.participantId === p.id);
            return (
              <li key={p.id} className="flex min-h-12 items-center gap-3 px-3">
                {mode === 'equal' ? (
                  <label className="flex min-h-11 flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5 accent-brand-600"
                      checked={chosen.includes(p.id)}
                      onChange={(e) =>
                        setChosen(
                          e.target.checked
                            ? active
                                .map((x) => x.id)
                                .filter((x) => x === p.id || chosen.includes(x))
                            : chosen.filter((x) => x !== p.id),
                        )
                      }
                    />
                    <span className="flex-1 font-medium">{p.isMe ? t.you : p.name}</span>
                    {share && (
                      <span className="text-sm text-ink-500 tabular-nums">
                        {money(share.cents)}
                      </span>
                    )}
                  </label>
                ) : (
                  <label className="flex flex-1 items-center gap-3">
                    <span className="flex-1 font-medium">{p.isMe ? t.you : p.name}</span>
                    <input
                      className="min-h-11 w-28 rounded-xl px-3 text-right tabular-nums ring-1 ring-ink-200 focus:ring-2 focus:ring-brand-600 focus:outline-none"
                      inputMode="decimal"
                      aria-label={format(t.form.shareFor, { name: p.name })}
                      value={exact[p.id] ?? ''}
                      onChange={(e) => setExact({ ...exact, [p.id]: e.target.value })}
                      placeholder={amountPlaceholder(locale)}
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        {mode === 'equal' && cents && chosen.length > 0 && equal[equal.length - 1] && (
          <p className="mt-2 text-sm text-ink-500">
            {format(t.form.each, { amount: money(equal[equal.length - 1]?.cents ?? 0) })}
          </p>
        )}
        {mode === 'exact' && cents && (
          <p
            aria-live="polite"
            className={`mt-2 text-sm font-medium ${left === 0 ? 'text-emerald-700' : 'text-amber-800'}`}
          >
            {left === 0
              ? t.form.matches
              : left > 0
                ? format(t.form.remaining, { amount: money(left) })
                : format(t.form.over, { amount: money(-left) })}
          </p>
        )}
        <ErrorText text={err('participantIds') ?? err('shares')} />
      </fieldset>

      <fieldset>
        <legend className={label}>{t.form.category}</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              className={chip(category === c)}
              onClick={() => setCategory(c)}
            >
              {(t.category as Record<string, string>)[c]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className={label}>
        {t.form.date}
        <input
          type="date"
          className={input}
          value={spentOn}
          max={view.today}
          onChange={(e) => setSpentOn(e.target.value)}
          aria-invalid={!!err('spentOn')}
        />
      </label>
      <ErrorText text={err('spentOn')} />

      <label className={label} htmlFor={`${id}-note`}>
        {t.form.note}
      </label>
      <div className="-mt-4">
        <input
          id={`${id}-note`}
          className={input}
          value={note}
          maxLength={EXPENSE_DESCRIPTION_MAX}
          placeholder={t.form.noteHint}
          aria-describedby={`${id}-count`}
          onChange={(e) => setNote(e.target.value)}
        />
        <p id={`${id}-count`} className="mt-1 text-right text-xs text-ink-500">
          {format(t.form.noteCount, { count: [...note].length })}
        </p>
        {risky && (
          <p
            role="status"
            className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200"
          >
            <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.form.moneyTip}
          </p>
        )}
        <ErrorText text={err('description')} />
      </div>

      {/* Field errors are shown next to their field; the general error only when there is none. */}
      <ErrorText text={Object.keys(fieldErrors).length ? null : error} />
      <div className="sticky -bottom-5 -mx-5 flex flex-col gap-2 border-t border-ink-100 bg-surface px-5 py-3 sm:static sm:mx-0 sm:flex-row-reverse sm:border-0 sm:p-0">
        <button type="submit" className={btn.primary} disabled={pending}>
          <Spinner on={pending} />
          {expense ? t.form.saveEdit : t.form.save}
        </button>
        {!expense && (
          <button
            type="button"
            className={btn.secondary}
            disabled={pending}
            onClick={() => submit(true)}
          >
            {t.form.saveAndNew}
          </button>
        )}
      </div>
    </form>
  );
}
