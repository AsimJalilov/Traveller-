import { z } from 'zod';

export const ratingInputSchema = z.object({
  stars: z.coerce.number().int('stars').min(1, 'stars').max(5, 'stars'),
  comment: z
    .string()
    .trim()
    .max(500, 'comment')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
});
export type RatingInput = z.output<typeof ratingInputSchema>;

/** How long after the trip ends people can still rate each other. */
export const RATING_WINDOW_DAYS = 60;
const DAY = 86_400_000;

/**
 * Only the planner and an accepted member rate each other, after the trip and within the window.
 * A member who withdrew or was declined never travelled together with the planner.
 */
export function canRate(
  i: {
    raterId: string;
    rateeId: string;
    ownerId: string;
    requesterId: string;
    status: 'pending' | 'accepted' | 'declined' | 'cancelled';
    endDate: Date;
  },
  now: Date,
): 'ok' | 'notMember' | 'tooEarly' | 'tooLate' {
  const pair =
    (i.raterId === i.ownerId && i.rateeId === i.requesterId) ||
    (i.raterId === i.requesterId && i.rateeId === i.ownerId);
  if (!pair || i.status !== 'accepted') return 'notMember';
  const end = i.endDate.getTime() + DAY; // the last day of the trip counts as travelling
  if (now.getTime() < end) return 'tooEarly';
  if (now.getTime() > end + RATING_WINDOW_DAYS * DAY) return 'tooLate';
  return 'ok';
}

export interface RatingSummary {
  average: number;
  count: number;
}

export function summarizeRatings(stars: readonly number[]): RatingSummary | null {
  if (stars.length === 0) return null;
  const avg = stars.reduce((a, b) => a + b, 0) / stars.length;
  return { average: Math.round(avg * 10) / 10, count: stars.length };
}
