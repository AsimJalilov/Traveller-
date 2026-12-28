'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import { BODY_MAX_WORDS, BODY_MIN_WORDS, BODY_WARN_WORDS } from '@travelapp/core';
import { format } from '@travelapp/i18n';
import type { TipsT } from './ui';

export type WordBand = 'short' | 'ok' | 'warn' | 'over';

export function wordBand(n: number): WordBand {
  if (n < BODY_MIN_WORDS) return 'short';
  if (n < BODY_WARN_WORDS) return 'ok';
  if (n <= BODY_MAX_WORDS) return 'warn';
  return 'over';
}

/**
 * Live counter under the tip text. The number is in `id` (for `aria-describedby`); the polite
 * live region speaks only when the band changes (150, 801, 851), not on every key.
 */
export function WordCounter({ t, count, id }: { t: TipsT; count: number; id: string }) {
  const band = wordBand(count);
  const [announce, setAnnounce] = useState('');
  const last = useRef(band);
  const total = format(t.form.words, { count });
  const extra =
    band === 'short'
      ? format(t.form.wordsNeed, { count: BODY_MIN_WORDS - count })
      : band === 'ok'
        ? t.form.wordsEnough
        : band === 'warn'
          ? format(t.form.wordsLeft, { count: BODY_MAX_WORDS - count })
          : format(t.form.wordsOver, { count: count - BODY_MAX_WORDS });
  useEffect(() => {
    if (last.current !== band) {
      last.current = band;
      setAnnounce(`${total} · ${extra}`);
    }
  }, [band, total, extra]);
  const tone =
    band === 'short'
      ? 'text-ink-500'
      : band === 'ok'
        ? 'text-emerald-700'
        : band === 'warn'
          ? 'text-amber-800'
          : 'text-rose-700';
  const Icon =
    band === 'ok'
      ? CircleCheck
      : band === 'warn'
        ? TriangleAlert
        : band === 'over'
          ? CircleX
          : null;
  return (
    <div className="mt-1.5 text-right">
      <p id={id} className={`inline-flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
        <span>{total}</span>
        <span aria-hidden>·</span>
        {Icon && <Icon aria-hidden className="size-4" />}
        <span>{extra}</span>
      </p>
      {band === 'short' && (
        <div aria-hidden className="mt-1 ml-auto h-1 w-40 overflow-hidden rounded-full bg-ink-100">
          <div
            className="h-full rounded-full bg-brand-600"
            style={{ width: `${Math.min(100, (count / BODY_MIN_WORDS) * 100)}%` }}
          />
        </div>
      )}
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
    </div>
  );
}
