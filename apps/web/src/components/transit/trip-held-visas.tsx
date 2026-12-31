'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { saveHeldVisasAction } from '@/app/[locale]/trips/transit-actions';
import { buttonClass } from '@/components/ui/button';
import { HeldVisaChips, type HeldLabels, type HeldValue } from './held-visas';

/** Trip page: "Etibarlı … vizanız var?" chips, Saxla / Sonra. Saved per trip, codes only. */
export function TripHeldVisas({
  tripId,
  locale,
  initial,
  labels,
  t,
}: {
  tripId: string;
  locale: string;
  initial: HeldValue | null;
  labels: HeldLabels;
  t: { question: string; note: string; save: string; saved: string; later: string; error: string };
}) {
  const router = useRouter();
  const [value, setValue] = useState<HeldValue>(
    initial ?? { visas: [], residence: [], none: false },
  );
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [pending, start] = useTransition();
  if (!open) return null;
  return (
    <div
      className="mt-4 space-y-3 rounded-group bg-canvas p-4 ring-1 ring-separator"
      data-testid="trip-held"
    >
      <p className="text-sm font-semibold text-label">{t.question}</p>
      <HeldVisaChips
        value={value}
        onChange={(v) => {
          setValue(v);
          setStatus('idle');
        }}
        labels={labels}
        idPrefix={`held-${tripId}`}
      />
      <p className="text-xs text-secondary-label">{t.note}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          className={buttonClass({ variant: 'tinted' })}
          onClick={() =>
            start(async () => {
              const r = await saveHeldVisasAction(tripId, locale, value);
              setStatus(r.ok ? 'saved' : 'error');
              if (r.ok) router.refresh();
            })
          }
        >
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {t.save}
        </button>
        {!initial ? (
          <button
            type="button"
            className={buttonClass({ variant: 'plain' })}
            onClick={() => setOpen(false)}
          >
            {t.later}
          </button>
        ) : null}
        <span role="status" className="text-sm text-secondary-label">
          {status === 'saved' ? t.saved : status === 'error' ? t.error : ''}
        </span>
      </div>
    </div>
  );
}
