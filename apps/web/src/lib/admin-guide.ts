import 'server-only';
import { effectiveReviewReason, needsReview } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { formatDate, type Locale } from '@travelapp/i18n';
import type { SourceChangeInfo } from '@/components/admin/visa-guide-editor';

/** The "source changed / unreachable" panel for the editor, with old and new excerpts. */
export async function sourceChangeInfo(
  locale: Locale,
  record: {
    sourceUrl: string;
    reviewReason: 'stale' | 'source_changed' | 'source_unreachable' | null;
    reviewSince: Date | null;
    lastVerifiedAt: Date;
    published: unknown;
  },
): Promise<SourceChangeInfo | null> {
  const reason = effectiveReviewReason(record, (d) => needsReview(d));
  if (reason !== 'source_changed' && reason !== 'source_unreachable') return null;
  const snap = await visaGuideRepo.getSnapshot(getPrisma(), record.sourceUrl);
  return {
    reason,
    since: record.reviewSince
      ? formatDate(locale, record.reviewSince, { dateStyle: 'medium' })
      : null,
    url: record.sourceUrl,
    excerpt: snap?.excerpt ?? null,
    previousExcerpt: snap?.previousExcerpt ?? null,
  };
}
