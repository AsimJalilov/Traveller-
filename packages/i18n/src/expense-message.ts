import { format, formatNumber, plural } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/**
 * Trip expense split: amounts, worker notices and the "share as text" summary. Messages carry
 * names, amounts and the category only: never expense descriptions or trip notes.
 */

/** "18,40 AZN" — always two decimals and the currency code (the code is clearer than ₼/₾/₺). */
export function formatExpenseAmount(locale: Locale, cents: number, currency: string): string {
  return `${formatNumber(locale, cents / 100, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}\u00a0${currency}`;
}

/** Exchange rate in the same locale format as amounts: "0,6312" (az) / "0.6312" (en). */
export function formatExpenseRate(locale: Locale, rateMicros: number): string {
  const r = rateMicros / 1_000_000;
  return formatNumber(
    locale,
    r,
    r >= 0.01
      ? { minimumFractionDigits: 4, maximumFractionDigits: 4 }
      : { maximumSignificantDigits: 4 },
  );
}

/** "0,00" / "0.00": the amount placeholder in the UI language. */
export const amountPlaceholder = (locale: Locale) =>
  formatNumber(locale, 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type ExpenseNoticeInput =
  | {
      kind: 'added';
      trip: string;
      name: string;
      amountCents: number;
      shareCents: number;
      currency: string;
      category: string;
      url: string;
    }
  | {
      kind: 'addedMany';
      trip: string;
      count: number;
      balanceCents: number;
      currency: string;
      url: string;
    }
  | {
      kind: 'confirmAsk' | 'markedPaid' | 'confirmed' | 'declined';
      trip: string;
      name: string;
      amountCents: number;
      currency: string;
      url: string;
    };

/** Signed balance in words-friendly form: "+24,00 AZN" / "−18,40 AZN" / "0,00 AZN". */
export function signedExpenseAmount(locale: Locale, cents: number, currency: string) {
  const abs = formatExpenseAmount(locale, Math.abs(cents), currency);
  return cents > 0 ? `+${abs}` : cents < 0 ? `−${abs}` : abs;
}

export function buildExpenseNotice(locale: Locale, i: ExpenseNoticeInput) {
  const t = getMessages(locale).expenses;
  const n = t.notify;
  const money = (c: number) => formatExpenseAmount(locale, c, i.currency);
  const name = 'name' in i ? i.name || n.someone : '';
  let text: string;
  switch (i.kind) {
    case 'added':
      text = format(n.added, {
        trip: i.trip,
        name,
        amount: money(i.amountCents),
        category: (t.category as Record<string, string>)[i.category] ?? t.category.other,
        share: money(i.shareCents),
      });
      break;
    case 'addedMany':
      text = plural(locale, n.addedMany, i.count, {
        trip: i.trip,
        balance: signedExpenseAmount(locale, i.balanceCents, i.currency),
      });
      break;
    default:
      text = format(n[i.kind], { trip: i.trip, name, amount: money(i.amountCents) });
  }
  return {
    subject: text,
    text: n.footer,
    url: i.url,
    linkLabel: n.link,
  };
}

export interface ShareSummaryInput {
  trip: string;
  currency: string;
  totalCents: number;
  count: number;
  /** Names already resolved (display names / plain names / "Silinmiş istifadəçi"). */
  transfers: { from: string; to: string; amount: number }[];
}

/** "Mətn kimi paylaş": totals and suggested transfers, no descriptions or notes. */
export function shareSummaryText(locale: Locale, s: ShareSummaryInput): string {
  const t = getMessages(locale).expenses;
  const money = (c: number) => formatExpenseAmount(locale, c, s.currency);
  const lines = [
    format(t.share.title, { trip: s.trip }),
    format(t.share.total, {
      total: money(s.totalCents),
      count: plural(locale, t.expensesCount, s.count),
    }),
    '',
  ];
  if (s.transfers.length === 0) lines.push(t.share.settled);
  else {
    lines.push(t.share.transfers);
    for (const x of s.transfers)
      lines.push(format(t.share.line, { from: x.from, to: x.to, amount: money(x.amount) }));
  }
  lines.push('', t.share.footer);
  return lines.join('\n');
}
