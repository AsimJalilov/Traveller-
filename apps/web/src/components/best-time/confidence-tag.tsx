import { CircleAlert, CircleDot, CircleSlash, ShieldCheck } from 'lucide-react';
import type { Confidence } from '@travelapp/core';

const ICON = { good: ShieldCheck, medium: CircleDot, low: CircleAlert, none: CircleSlash } as const;
const TONE: Record<Confidence, string> = {
  good: 'text-ink-900',
  medium: 'text-ink-700',
  low: 'text-ink-700',
  none: 'text-ink-500',
};

/** Confidence as icon + word (never colour only). */
export function ConfidenceTag({
  level,
  text,
  className = '',
}: {
  level: Confidence;
  /** Short word ("Orta") in bars, full form ("Etibar: orta") elsewhere. */
  text: string;
  className?: string;
}) {
  const Icon = ICON[level];
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${TONE[level]} ${className}`}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {text}
    </span>
  );
}
