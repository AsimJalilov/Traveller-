import { describe, expect, it } from 'vitest';
import { priceTrend } from './trend';

describe('priceTrend', () => {
  it('needs the latest price and two earlier ones', () => {
    expect(priceTrend([])).toBeNull();
    expect(priceTrend([15_500, 8_700])).toBeNull();
    expect(priceTrend([null, 15_500, null, 8_700])).toBeNull();
  });
  it('compares the latest price with the median of earlier checks', () => {
    expect(priceTrend([15_000, 16_000, 15_500, 8_700])).toEqual({
      typicalCents: 15_500,
      percent: -44,
      direction: 'down',
    });
  });
  it('uses the mean of the two middle prices for an even count', () => {
    expect(priceTrend([10_000, 12_000, 11_500])?.typicalCents).toBe(11_000);
  });
  it('reports rises and treats small changes as flat', () => {
    expect(priceTrend([10_000, 10_000, 11_200])).toMatchObject({ percent: 12, direction: 'up' });
    expect(priceTrend([10_000, 10_000, 10_200])).toMatchObject({ percent: 2, direction: 'flat' });
  });
  it('ignores checks without a price', () => {
    expect(priceTrend([null, 10_000, null, 10_000, 8_000])).toMatchObject({ percent: -20 });
  });
});
