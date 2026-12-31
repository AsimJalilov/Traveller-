import { AlertTriangle, FileWarning, Info, ShieldCheck, XCircle } from 'lucide-react';
import type { TransitVerdict } from '@travelapp/core';

const STYLE: Record<TransitVerdict, { cls: string; Icon: typeof Info }> = {
  visa_required: { cls: 'bg-rose-50 text-rose-800 ring-rose-200', Icon: XCircle },
  eta_required: { cls: 'bg-amber-50 text-amber-900 ring-amber-200', Icon: FileWarning },
  conditional: { cls: 'bg-amber-50 text-amber-900 ring-amber-200', Icon: AlertTriangle },
  unknown: { cls: 'bg-ink-50 text-ink-700 ring-ink-200', Icon: Info },
  ok: { cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200', Icon: ShieldCheck },
};

/**
 * Transit verdict: icon + word, never colour alone. `compact` surfaces (cards, lists) never
 * show "ok" (no green without the full result) and render nothing for it.
 */
export function TransitBadge({
  verdict,
  label,
  size = 'md',
  compact = false,
}: {
  verdict: TransitVerdict;
  label: string;
  size?: 'sm' | 'md';
  compact?: boolean;
}) {
  if (compact && verdict === 'ok') return null;
  const s = STYLE[verdict];
  return (
    <span
      data-testid="transit-badge"
      data-verdict={verdict}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset ${s.cls} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'
      }`}
    >
      <s.Icon aria-hidden className={size === 'sm' ? 'size-3.5 shrink-0' : 'size-4 shrink-0'} />
      <span className="min-w-0">{label}</span>
    </span>
  );
}
