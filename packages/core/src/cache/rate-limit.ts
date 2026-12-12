/**
 * Limits calls to a provider: at most `maxConcurrent` in flight and at least
 * `minIntervalMs` between call starts (e.g. 1000/rps). Calls queue in order.
 */
export class RateLimiter {
  private active = 0;
  private lastStart = Number.NEGATIVE_INFINITY;
  private readonly queue: Array<() => void> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly minIntervalMs = 0,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
  ) {
    if (maxConcurrent < 1) throw new Error('maxConcurrent must be >= 1');
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    } else {
      this.active++;
    }
    try {
      const wait = this.lastStart + this.minIntervalMs - this.now();
      this.lastStart = Math.max(this.now(), this.lastStart + this.minIntervalMs);
      if (wait > 0) await this.sleep(wait);
      return await task();
    } finally {
      const next = this.queue.shift();
      if (next) next();
      else this.active--;
    }
  }
}
