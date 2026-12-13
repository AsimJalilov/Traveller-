import { describe, expect, it } from 'vitest';
import {
  checkLimit,
  MemoryCounterStore,
  RedisCounterStore,
  type CounterStore,
} from './request-limit';

const rule = { name: 't', max: 3, windowSeconds: 60 };

describe('checkLimit', () => {
  it('allows up to max per window, then blocks with retryAfter', async () => {
    let t = 1_200_000_020_000; // 20s into a minute window
    const store = new MemoryCounterStore(() => t);
    const now = () => t;
    for (let i = 0; i < 3; i++)
      expect((await checkLimit(store, rule, 'u1', now)).allowed).toBe(true);
    const blocked = await checkLimit(store, rule, 'u1', now);
    expect(blocked).toEqual({ allowed: false, retryAfter: 40 });
    // Other subjects are independent.
    expect((await checkLimit(store, rule, 'u2', now)).allowed).toBe(true);
    // Next window resets.
    t += 40_000;
    expect((await checkLimit(store, rule, 'u1', now)).allowed).toBe(true);
  });

  it('fails open when the store errors, and ignores empty subjects', async () => {
    const broken: CounterStore = { incr: () => Promise.reject(new Error('down')) };
    expect((await checkLimit(broken, rule, 'u1')).allowed).toBe(true);
    const store = new MemoryCounterStore();
    for (let i = 0; i < 10; i++) expect((await checkLimit(store, rule, '')).allowed).toBe(true);
  });

  it('uses INCR + EXPIRE NX in one Redis transaction', async () => {
    const calls: string[] = [];
    let n = 0;
    const fake = {
      multi: () => ({
        incr: (k: string) => calls.push(`incr ${k}`),
        expire: (k: string, s: number, m: string) => calls.push(`expire ${k} ${s} ${m}`),
        exec: async () => [[null, ++n] as [null, number], [null, 1] as [null, number]],
      }),
    };
    const store = new RedisCounterStore(fake);
    expect(await store.incr('k', 60)).toBe(1);
    expect(await store.incr('k', 60)).toBe(2);
    expect(calls[0]).toBe('incr travelapp:rl:k');
    expect(calls[1]).toBe('expire travelapp:rl:k 60 NX');
    const failing = new RedisCounterStore({
      multi: () => ({ incr: () => 0, expire: () => 0, exec: async () => [[new Error('x'), null]] }),
    });
    await expect(failing.incr('k', 60)).rejects.toThrow('x');
  });
});
