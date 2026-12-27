'use client';

import { useCallback, useRef, useState, useTransition } from 'react';
import { plural, type Locale } from '@travelapp/i18n';
import { loadMoreAction } from '@/app/[locale]/discount-codes/actions';
import { ErrorText, Spinner, btn } from '@/components/expenses/expense-ui';
import type { CardCode } from '@/lib/discount-codes';
import { DiscountCodeCard, type DcT } from './code-card';

/** The cards (one column on phone, two at lg), the count line and "Daha çox göstər". */
export function CodeList({
  t,
  locale,
  initial,
  nextCursor: firstCursor,
  total,
  params,
  signedIn,
  signInHref,
}: {
  t: DcT;
  locale: Locale;
  initial: CardCode[];
  nextCursor: string | null;
  total: number;
  params: Record<string, string>;
  signedIn: boolean;
  signInHref: string;
}) {
  const [items, setItems] = useState(initial);
  const [count, setCount] = useState(total);
  const [cursor, setCursor] = useState(firstCursor);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const listRef = useRef<HTMLUListElement>(null);
  const qs = new URLSearchParams(params).toString();
  const backHref = `/${locale}/discount-codes${qs ? `?${qs}` : ''}`;

  const more = () =>
    start(async () => {
      if (!cursor) return;
      setError(null);
      try {
        const r = await loadMoreAction(params, cursor, locale);
        setItems((xs) => [...xs, ...r.items.filter((i) => !xs.some((x) => x.id === i.id))]);
        setCursor(r.nextCursor);
      } catch {
        setError(t.errors.loadError);
      }
    });

  const gone = useCallback((id: string) => {
    setItems((xs) => {
      const i = xs.findIndex((x) => x.id === id);
      const next = xs[i + 1] ?? xs[i - 1];
      // Focus moves to the next card, or to the heading when none is left.
      requestAnimationFrame(() => {
        const el = next
          ? listRef.current?.querySelector<HTMLElement>(`[data-code-id="${next.id}"]`)
          : document.querySelector<HTMLElement>('h1');
        el?.focus();
      });
      return xs.filter((x) => x.id !== id);
    });
    setCount((c) => Math.max(0, c - 1));
  }, []);

  return (
    <>
      <p aria-live="polite" className="text-sm text-ink-500">
        {plural(locale, t.resultCount, count)}
      </p>
      <ul ref={listRef} className="mt-3 grid gap-4 lg:grid-cols-2">
        {items.map((c) => (
          <li key={c.id}>
            <DiscountCodeCard
              t={t}
              locale={locale}
              card={c}
              signedIn={signedIn}
              signInHref={signInHref}
              onGone={gone}
              backHref={backHref}
            />
          </li>
        ))}
      </ul>
      {cursor && (
        <div className="mt-6 text-center">
          <button type="button" onClick={more} disabled={pending} className={btn.secondary}>
            <Spinner on={pending} />
            {t.loadMore}
          </button>
        </div>
      )}
      <ErrorText text={error} />
    </>
  );
}
