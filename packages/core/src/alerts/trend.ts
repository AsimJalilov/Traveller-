/** How the latest price compares with what this route usually costs. */
export interface PriceTrend {
  /** Median of the earlier checks: "usually ~X". */
  typicalCents: number;
  /** Latest price vs typical, whole percent; negative = cheaper than usual. */
  percent: number;
  direction: 'down' | 'up' | 'flat';
}

/** Changes smaller than this are shown as "flat". */
const FLAT_PERCENT = 3;

/**
 * Prices in check order (oldest first); null checks (no price found) are ignored.
 * Needs the latest price plus at least two earlier ones, otherwise null.
 */
export function priceTrend(prices: readonly (number | null)[]): PriceTrend | null {
  const found = prices.filter((p): p is number => p !== null && p > 0);
  if (found.length < 3) return null;
  const last = found.at(-1) ?? 0;
  const earlier = found.slice(0, -1).sort((a, b) => a - b);
  const mid = Math.floor(earlier.length / 2);
  const at = (i: number) => earlier[i] ?? 0;
  const typicalCents = earlier.length % 2 ? at(mid) : Math.round((at(mid - 1) + at(mid)) / 2);
  const percent = Math.round(((last - typicalCents) / typicalCents) * 100);
  const direction = Math.abs(percent) < FLAT_PERCENT ? 'flat' : percent < 0 ? 'down' : 'up';
  return { typicalCents, percent, direction };
}
