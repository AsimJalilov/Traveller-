import {
  BedDouble,
  Bus,
  Info,
  LayoutGrid,
  Map,
  Plane,
  TrainFront,
  type LucideIcon,
} from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';

type DcT = Messages['discountCodes'];

/** Always-visible disclaimer (list, detail, form). */
export function Disclaimer({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2.5 rounded-2xl bg-ink-100/70 px-4 py-3 text-sm text-ink-700">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-700" />
      <span>{text}</span>
    </p>
  );
}

export const signInHref = (locale: Locale, next: string) =>
  `/${locale}/sign-in?next=${encodeURIComponent(next)}`;

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  all: LayoutGrid,
  hotel: BedDouble,
  airline: Plane,
  tour: Map,
  bus: Bus,
  train: TrainFront,
};

/** The reason in words for rejected / hidden / pending codes (poster views). */
export function statusReasonText(t: DcT, status: string, reason: string | null): string | null {
  if (status === 'pending') return t.status.pendingNote;
  if (status === 'hidden' && reason === 'auto') return t.status.autoHidden;
  if (status === 'hidden' && reason === 'admin:suspended') return t.status.suspendedNote;
  if ((status === 'rejected' || status === 'hidden') && reason?.startsWith('admin:'))
    return (t.rejectReason as Record<string, string>)[reason.slice(6)] ?? t.rejectReason.other;
  return null;
}
