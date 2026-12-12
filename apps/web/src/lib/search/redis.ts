import 'server-only';
import Redis from 'ioredis';
import { RedisCache, type Cache } from '@travelapp/core';

const globalForRedis = globalThis as unknown as { travelRedis?: Redis | null };

/** Shared Redis cache; undefined when REDIS_URL is not set. Failures never block a search. */
export function getSearchCache(): Cache | undefined {
  if (globalForRedis.travelRedis === undefined) {
    const url = process.env.REDIS_URL;
    globalForRedis.travelRedis = url
      ? new Redis(url, {
          lazyConnect: true,
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 1000,
        })
      : null;
    globalForRedis.travelRedis?.on('error', () => {
      /* logged by callers when a command fails; avoid unhandled error events */
    });
    void globalForRedis.travelRedis?.connect().catch(() => undefined);
  }
  return globalForRedis.travelRedis ? new RedisCache(globalForRedis.travelRedis) : undefined;
}
