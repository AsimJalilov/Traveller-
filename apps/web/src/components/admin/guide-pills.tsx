import { AlertTriangle, CheckCircle2, Clock, CloudOff } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';

type T = Messages['admin']['visaGuide'];
type Review = 'source_changed' | 'source_unreachable' | 'stale' | null;

/** Status, review and "on the site" pills: icon + text, never colour only. */
export function GuideStatusPills({
  t,
  status,
  review,
  hasPublished,
  neverVerified = false,
}: {
  t: T;
  status: 'draft' | 'published';
  review: Review;
  hasPublished: boolean;
  /** Seeded skeleton no admin has checked yet. */
  neverVerified?: boolean;
}) {
  const pill =
    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1';
  const ReviewIcon =
    review === 'source_changed'
      ? AlertTriangle
      : review === 'source_unreachable'
        ? CloudOff
        : Clock;
  return (
    <span className="flex flex-wrap gap-1.5">
      <span
        className={`${pill} ${status === 'published' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-ink-50 text-ink-700 ring-ink-200'}`}
      >
        {t.status[status]}
      </span>
      {review ? (
        <span className={`${pill} bg-amber-50 text-amber-900 ring-amber-200`}>
          <ReviewIcon className="size-3.5" aria-hidden />
          {t.review[review]}
        </span>
      ) : (
        <span className={`${pill} bg-surface text-ink-500 ring-ink-200`}>
          <CheckCircle2 className="size-3.5" aria-hidden />
          {t.review.none}
        </span>
      )}
      {neverVerified && (
        <span className={`${pill} bg-surface text-ink-700 ring-ink-200`}>
          <Clock className="size-3.5" aria-hidden />
          {t.neverVerified}
        </span>
      )}
      <span className={`${pill} bg-surface text-ink-500 ring-ink-200`}>
        {hasPublished ? t.site.live : t.site.hidden}
      </span>
    </span>
  );
}
