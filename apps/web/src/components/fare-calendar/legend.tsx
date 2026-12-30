import { PartyPopper, Star, TrendingDown, TrendingUp } from 'lucide-react';
import type { CalendarLabels } from './types';

/** Band styles: never colour alone (icon + word in the legend, icon + name in each cell). */
export const BAND_CLS = {
  cheapest: 'bg-brand-700 text-on-fill font-bold ring-2 ring-brand-900',
  cheap: 'bg-brand-100 text-brand-900',
  mid: 'bg-ink-50 text-ink-700',
  high: 'bg-amber-50 text-amber-900',
  none: 'bg-surface text-ink-500',
} as const;

export type BandKey = keyof typeof BAND_CLS;

export function BandIcon({ band, className = 'size-3.5' }: { band: BandKey; className?: string }) {
  if (band === 'cheapest') return <Star aria-hidden className={`${className} fill-current`} />;
  if (band === 'cheap') return <TrendingDown aria-hidden className={className} />;
  if (band === 'high') return <TrendingUp aria-hidden className={className} />;
  return null;
}

export function Legend({
  labels,
  holidays = false,
}: {
  labels: CalendarLabels;
  /** A published rest day is in view: one more item. */
  holidays?: boolean;
}) {
  const items: BandKey[] = ['cheapest', 'cheap', 'mid', 'high', 'none'];
  return (
    <div className="mt-4">
      <h3 className="sr-only">{labels.legendTitle}</h3>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-700">
        {items.map((b) => (
          <li key={b} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className={`grid size-6 place-items-center rounded-md ring-1 ring-ink-200 ${BAND_CLS[b]}`}
            >
              {b === 'none' ? '—' : <BandIcon band={b} />}
            </span>
            {labels.legend[b]}
          </li>
        ))}
        {holidays && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="grid size-6 place-items-center rounded-md bg-surface ring-2 ring-sun-400"
            >
              <PartyPopper className="size-3.5" />
            </span>
            {labels.holidayLegend}
          </li>
        )}
      </ul>
    </div>
  );
}
