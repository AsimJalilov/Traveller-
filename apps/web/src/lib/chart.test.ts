import { describe, expect, it } from 'vitest';
import { niceTicks, priceTicks } from './chart';

describe('niceTicks', () => {
  it('produces clean, covering steps', () => {
    expect(niceTicks(8_550, 13_650)).toEqual([8_000, 10_000, 12_000, 14_000]);
    expect(niceTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  });
  it('handles a flat series', () => {
    const t = niceTicks(10_000, 10_000);
    expect(t[0]).toBeLessThan(10_000);
    expect(t.at(-1)).toBeGreaterThan(10_000);
  });
  it('includes the target and skips missing prices', () => {
    const t = priceTicks([12_000, null, 15_000], 9_000);
    expect(t[0]).toBeLessThanOrEqual(9_000 * 0.95);
    expect(t.at(-1)).toBeGreaterThanOrEqual(15_000);
  });
});
