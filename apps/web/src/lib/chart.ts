/** Clean tick values (1, 2, 2.5, 5 × 10^n steps), about `count` intervals. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    min = min * 0.9;
    max = max * 1.1 || 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/** Y ticks for a price chart: all prices plus the target, with a little headroom. */
export function priceTicks(prices: Array<number | null>, targetCents: number): number[] {
  const values = [...prices.filter((p): p is number => p !== null), targetCents];
  return niceTicks(Math.min(...values) * 0.95, Math.max(...values) * 1.05);
}
