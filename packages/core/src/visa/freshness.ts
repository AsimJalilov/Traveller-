export const VISA_RECORD_MAX_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Freshness =
  | { status: 'fresh'; ageDays: number; daysUntilStale: number }
  | { status: 'needs_review'; ageDays: number };

/**
 * A record is "needs review" once it is strictly older than `maxAgeDays`.
 * Future dates (clock skew, typos) are treated as verified "now".
 */
export function getFreshness(
  lastVerifiedAt: Date,
  now: Date = new Date(),
  maxAgeDays: number = VISA_RECORD_MAX_AGE_DAYS,
): Freshness {
  if (Number.isNaN(lastVerifiedAt.getTime())) {
    throw new TypeError('lastVerifiedAt is not a valid date');
  }
  const ageDays = Math.max(0, Math.floor((now.getTime() - lastVerifiedAt.getTime()) / DAY_MS));
  if (ageDays > maxAgeDays) return { status: 'needs_review', ageDays };
  return { status: 'fresh', ageDays, daysUntilStale: maxAgeDays - ageDays };
}

export function needsReview(lastVerifiedAt: Date, now: Date = new Date()): boolean {
  return getFreshness(lastVerifiedAt, now).status === 'needs_review';
}

/** Date before which a record counts as stale — handy for DB queries (`lastVerifiedAt < cutoff`). */
export function staleCutoff(now: Date = new Date(), maxAgeDays = VISA_RECORD_MAX_AGE_DAYS): Date {
  return new Date(now.getTime() - (maxAgeDays + 1) * DAY_MS);
}
