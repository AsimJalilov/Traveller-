import Link from 'next/link';
import { ArrowRight, ReceiptText } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import type { ledgerCard } from '@/lib/expenses';

/** "Xərclər" card on the trip and plan pages: balance + link, or "start" / "join". */
export function ExpensesCard({
  t,
  href,
  card,
  mode,
  className = '',
}: {
  t: Messages['expenses'];
  href: string;
  card: ReturnType<typeof ledgerCard>;
  /** No ledger yet: owner may start; accepted plan member may join. */
  mode: 'ledger' | 'start' | 'join';
  className?: string;
}) {
  return (
    <section
      aria-labelledby="expenses-card-title"
      className={`rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 ${className}`}
    >
      <h2 id="expenses-card-title" className="flex items-center gap-2 text-lg font-bold">
        <ReceiptText aria-hidden className="size-5 text-brand-600" /> {t.card.title}
      </h2>
      {card ? (
        <>
          <p
            className={`mt-2 font-semibold ${card.direction === 'owes' ? 'text-rose-700' : card.direction === 'owed' ? 'text-emerald-700' : 'text-ink-900'}`}
          >
            {card.balance}
          </p>
          <p className="text-sm text-ink-500 tabular-nums">{card.total}</p>
        </>
      ) : (
        <p className="mt-2 text-ink-700">{mode === 'join' ? t.card.joinHint : t.card.startHint}</p>
      )}
      <Link
        href={href}
        className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
      >
        {card ? t.card.open : mode === 'join' ? t.joinButton : t.card.start}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}
