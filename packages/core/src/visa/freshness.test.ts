import { describe, expect, it } from 'vitest';
import { getFreshness, needsReview, staleCutoff } from './freshness';

const now = new Date('2026-12-11T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe('getFreshness', () => {
  it('is fresh when verified today', () => {
    expect(getFreshness(now, now)).toEqual({ status: 'fresh', ageDays: 0, daysUntilStale: 30 });
  });

  it('is still fresh at exactly 30 days', () => {
    expect(getFreshness(daysAgo(30), now).status).toBe('fresh');
  });

  it('needs review after 30 days', () => {
    expect(getFreshness(daysAgo(31), now)).toEqual({ status: 'needs_review', ageDays: 31 });
  });

  it('treats future dates as fresh', () => {
    expect(getFreshness(daysAgo(-5), now).status).toBe('fresh');
  });

  it('throws on invalid dates', () => {
    expect(() => getFreshness(new Date('nope'), now)).toThrow(TypeError);
  });
});

describe('staleCutoff', () => {
  it('agrees with needsReview around the boundary', () => {
    const cutoff = staleCutoff(now);
    expect(needsReview(new Date(cutoff.getTime() - 1), now)).toBe(true);
    expect(needsReview(daysAgo(30), now)).toBe(false);
  });
});
