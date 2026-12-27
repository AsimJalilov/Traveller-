import 'server-only';
import { headers } from 'next/headers';
import {
  checkLimit,
  MemoryCounterStore,
  RedisCounterStore,
  type CounterStore,
  type LimitRule,
} from '@travelapp/core';
import { getRedis } from '@/lib/search/redis';

const globalForLimits = globalThis as unknown as { travelMemoryCounters?: MemoryCounterStore };

/** Redis when configured (shared across instances), otherwise per-process memory. */
export function counterStore(): CounterStore {
  const redis = getRedis();
  if (redis) return new RedisCounterStore(redis);
  globalForLimits.travelMemoryCounters ??= new MemoryCounterStore();
  return globalForLimits.travelMemoryCounters;
}

/** First address in X-Forwarded-For (set by the hosting proxy), else X-Real-IP. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || h.get('x-real-ip')?.trim() || 'unknown';
}

/** True when the request may proceed. Disabled with RATE_LIMITS=off (e.g. for load tests). */
export async function withinLimit(rule: LimitRule, subject: string): Promise<boolean> {
  if (process.env.RATE_LIMITS === 'off') return true;
  const r = await checkLimit(counterStore(), rule, subject);
  if (!r.allowed) console.warn(`[rate-limit] ${rule.name} blocked (retry in ${r.retryAfter}s)`);
  return r.allowed;
}
