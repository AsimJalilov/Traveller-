'use client';

import { useState, useTransition } from 'react';
import { AlertTriangle } from 'lucide-react';
import { setBuyAdviceAction } from '@/app/[locale]/alerts/actions';
import { Switch } from '@/components/trips/trip-controls';

/** The alert page switch: optimistic, reverted with a message when saving fails. Free for all. */
export function AlertBuyAdviceSwitch({
  alertId,
  initial,
  disabled,
  labels,
}: {
  alertId: string;
  initial: boolean;
  disabled: boolean;
  labels: { label: string; hint: string; pausedHint: string; error: string };
}) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState(false);
  const [, start] = useTransition();
  return (
    <div>
      <Switch
        id="buy-advice-switch"
        checked={on}
        disabled={disabled}
        label={labels.label}
        description={disabled ? labels.pausedHint : labels.hint}
        onChange={(v) => {
          setOn(v);
          setError(false);
          start(async () => {
            const r = await setBuyAdviceAction(alertId, v).catch(() => ({ ok: false }));
            if (!r.ok) {
              setOn(!v);
              setError(true);
            }
          });
        }}
      />
      <p aria-live="polite" className="text-sm font-medium text-rose-700">
        {error && (
          <span className="flex items-start gap-1.5">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {labels.error}
          </span>
        )}
      </p>
    </div>
  );
}
