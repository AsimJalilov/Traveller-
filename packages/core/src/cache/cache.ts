/** Minimal key/value cache with TTL. Values are JSON-serialisable. */
export interface Cache {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
}

/** The subset of a Redis client (ioredis / node-redis style) we need. */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
}

export class RedisCache implements Cache {
  constructor(
    private readonly redis: RedisLike,
    private readonly prefix = 'travelapp:',
  ) {}

  async get<T>(key: string) {
    const raw = await this.redis.get(this.prefix + key);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number) {
    if (ttlSeconds <= 0) return;
    await this.redis.set(this.prefix + key, JSON.stringify(value), 'EX', Math.ceil(ttlSeconds));
  }
}

export class MemoryCache implements Cache {
  private readonly store = new Map<string, { value: string; expires: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  async get<T>(key: string) {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return JSON.parse(hit.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number) {
    if (ttlSeconds <= 0) return;
    this.store.set(key, { value: JSON.stringify(value), expires: this.now() + ttlSeconds * 1000 });
  }
}

/** Cache read/write failures must never break a search: fall through to the source. */
export async function cached<T>(
  cache: Cache | undefined,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  if (cache) {
    try {
      const hit = await cache.get<{ v: T }>(key);
      if (hit) return hit.v;
    } catch {
      /* cache down: ignore */
    }
  }
  const value = await load();
  if (cache) {
    try {
      // Wrapped so that a cached `null` ("no price") is distinguishable from a miss.
      await cache.set(key, { v: value }, ttlSeconds);
    } catch {
      /* ignore */
    }
  }
  return value;
}

export const DEFAULT_SEARCH_CACHE_TTL_SECONDS = 3600;

export function parseTtl(raw: string | undefined, fallback = DEFAULT_SEARCH_CACHE_TTL_SECONDS) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}
