'use client';

import { useState, useTransition } from 'react';
import type { Locale } from '@travelapp/i18n';
import { loadMoreTipsAction } from '@/app/[locale]/tips/actions';
import { ErrorText, Spinner, btn } from '@/components/expenses/expense-ui';
import type { TipCard as TipCardData } from '@/lib/travel-tips';
import { TipCard } from './tip-card';
import type { TipsT } from './ui';

/** Cards (one column on phones, two from md) and "Daha çox göstər". */
export function TipList({
  t,
  visaTypes,
  locale,
  initial,
  nextCursor: firstCursor,
  params,
  q,
}: {
  t: TipsT;
  visaTypes: Record<string, string>;
  locale: Locale;
  initial: TipCardData[];
  nextCursor: string | null;
  params: Record<string, string>;
  q: string | null;
}) {
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(firstCursor);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const suffix = q ? `?q=${encodeURIComponent(q)}` : '';

  const more = () =>
    start(async () => {
      if (!cursor) return;
      setError(null);
      try {
        const r = await loadMoreTipsAction(params, cursor, locale);
        setItems((xs) => [...xs, ...r.items.filter((i) => !xs.some((x) => x.id === i.id))]);
        setCursor(r.nextCursor);
      } catch {
        setError(t.errors.loadError);
      }
    });

  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2" aria-busy={pending || undefined}>
        {items.map((tip) => (
          <li key={tip.id}>
            <TipCard
              t={t}
              visaTypes={visaTypes}
              locale={locale}
              tip={tip}
              href={`/${locale}/tips/${tip.id}${suffix}`}
            />
          </li>
        ))}
      </ul>
      {cursor && (
        <div className="mt-6 text-center">
          <button type="button" onClick={more} disabled={pending} className={btn.secondary}>
            <Spinner on={pending} />
            {pending ? t.loading : t.loadMore}
          </button>
        </div>
      )}
      <ErrorText text={error} />
    </>
  );
}
