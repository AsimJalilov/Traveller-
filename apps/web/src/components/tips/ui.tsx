import {
  BedDouble,
  Info,
  Landmark,
  LayoutGrid,
  Lightbulb,
  ShieldCheck,
  Siren,
  Stamp,
  TrainFront,
  UtensilsCrossed,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';

export type TipsT = Messages['tips'];

export const TIP_CATEGORY_ICONS: Record<string, LucideIcon> = {
  all: LayoutGrid,
  transport: TrainFront,
  money: Wallet,
  safety: ShieldCheck,
  scams: Siren,
  food: UtensilsCrossed,
  stay: BedDouble,
  sights: Landmark,
  connectivity: Wifi,
  visa_border: Stamp,
  other: Lightbulb,
};

/** Always-visible disclaimer (lists, tip page, form). */
export function TipsDisclaimer({ text, small = false }: { text: string; small?: boolean }) {
  return (
    <p
      className={`flex items-start gap-2.5 rounded-2xl bg-ink-100/70 px-4 py-3 text-ink-700 ${small ? 'text-xs' : 'text-sm'}`}
    >
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-700" />
      <span>{text}</span>
    </p>
  );
}

export const tipsSignInHref = (locale: Locale, next: string) =>
  `/${locale}/sign-in?next=${encodeURIComponent(next)}`;

export const chipCls =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap ring-1 ring-ink-200 bg-surface text-ink-700 hover:bg-ink-50 aria-[current=page]:bg-brand-600 aria-[current=page]:text-on-fill aria-[current=page]:ring-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

/** The reason in words for a hidden tip (author view). */
export function tipStatusText(t: TipsT, reason: string | null): string {
  if (reason === 'auto') return t.status.autoHidden;
  if (reason === 'admin:suspended') return t.status.suspendedNote;
  const key = reason?.startsWith('admin:') ? reason.slice(6) : '';
  const words = (t.reportReasons as Record<string, string>)[key] ?? t.reportReasons.other;
  return t.status.adminHidden.replace('{reason}', words);
}
