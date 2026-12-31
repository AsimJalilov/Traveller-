/**
 * Fixed-window request limits ("at most N per window per key") for abuse protection.
 * Fails open: if the counter store is down, requests are allowed.
 */
export interface LimitRule {
  /** Stable name, part of the counter key. */
  name: string;
  max: number;
  windowSeconds: number;
}

export const REQUEST_LIMITS = {
  search: { name: 'search', max: 30, windowSeconds: 60 },
  affiliateClick: { name: 'go', max: 60, windowSeconds: 60 },
  assistantBurst: { name: 'assistant', max: 5, windowSeconds: 60 },
  /** "Ən ucuz vaxt" questions per user per minute. */
  advisorBurst: { name: 'advisor', max: 5, windowSeconds: 60 },
  testNotification: { name: 'test-notify', max: 5, windowSeconds: 3600 },
  telegramLink: { name: 'tg-link', max: 10, windowSeconds: 3600 },
  pushSubscribe: { name: 'push-sub', max: 20, windowSeconds: 3600 },
  dataExport: { name: 'export', max: 10, windowSeconds: 3600 },
  phoneCodeSend: { name: 'phone-send', max: 3, windowSeconds: 600 },
  phoneCodeCheck: { name: 'phone-check', max: 8, windowSeconds: 600 },
  kycStart: { name: 'kyc-start', max: 5, windowSeconds: 3600 },
  planCreate: { name: 'plan-create', max: 10, windowSeconds: 86_400 },
  joinRequest: { name: 'join-request', max: 20, windowSeconds: 3600 },
  memberReport: { name: 'member-report', max: 10, windowSeconds: 86_400 },
  chatMessage: { name: 'chat-message', max: 60, windowSeconds: 600 },
  checkout: { name: 'checkout', max: 10, windowSeconds: 3600 },
  bookingSearch: { name: 'booking-search', max: 20, windowSeconds: 600 },
  bookingCreate: { name: 'booking-create', max: 5, windowSeconds: 3600 },
  /** Trip create / edit / switches / notes (web + API). */
  trips: { name: 'trips', max: 60, windowSeconds: 600 },
  flightTrack: { name: 'flight-track', max: 30, windowSeconds: 600 },
  duffelWebhook: { name: 'duffel-webhook', max: 600, windowSeconds: 60 },
  /** Trip expense split: writes (expenses, settle-ups, participants, invites). */
  expenses: { name: 'expenses', max: 60, windowSeconds: 600 },
  /** Invite preview + accept, per user and per IP. */
  expenseJoin: { name: 'expense-join', max: 10, windowSeconds: 600 },
  /** Offline trip pack downloads (mobile), per user. */
  offlinePack: { name: 'offline-pack', max: 30, windowSeconds: 600 },
  /** Gün-gün plan writes (add, edit, move, delete), per user (web + API). */
  tripPlan: { name: 'trip-plan', max: 60, windowSeconds: 600 },
  /** Tranzit viza yoxlaması (public checker): per IP, and per signed-in user. */
  transitCheck: { name: 'transit-check', max: 30, windowSeconds: 600 },
  transitCheckUser: { name: 'transit-check-user', max: 60, windowSeconds: 600 },
  /** Live Google routes on airport pages / cards, per IP and per signed-in user. */
  liveRoutes: { name: 'live-routes', max: 20, windowSeconds: 600 },
  /** Endirim kodları: new codes per user per day (web + API). */
  discountCodeCreate: { name: 'dc-create', max: 5, windowSeconds: 86_400 },
  /** Code reveals: per user, and a wider budget per IP. */
  discountCodeReveal: { name: 'dc-reveal', max: 60, windowSeconds: 3600 },
  discountCodeRevealIp: { name: 'dc-reveal-ip', max: 120, windowSeconds: 3600 },
  /** Single-use claims per user (the 3-per-7-days rule is checked in the database). */
  discountCodeClaim: { name: 'dc-claim', max: 10, windowSeconds: 3600 },
  discountCodeFeedback: { name: 'dc-feedback', max: 60, windowSeconds: 3600 },
  discountCodeReport: { name: 'dc-report', max: 10, windowSeconds: 86_400 },
  /** Edits and withdrawals by the poster. */
  discountCodeEdit: { name: 'dc-edit', max: 30, windowSeconds: 3600 },
  /** Səyyah məsləhətləri: published tips per user per day (refused submits do not count). */
  travelTipCreate: { name: 'tip-create', max: 3, windowSeconds: 86_400 },
  travelTipEdit: { name: 'tip-edit', max: 20, windowSeconds: 3600 },
  travelTipVote: { name: 'tip-vote', max: 100, windowSeconds: 3600 },
  travelTipReport: { name: 'tip-report', max: 10, windowSeconds: 86_400 },
  /** Every create / edit submit (published or refused), so the topic check is not probed. */
  travelTipCheck: { name: 'tip-check', max: 10, windowSeconds: 3600 },
  /** Signed-out API reads and searches, per IP. */
  travelTipListIp: { name: 'tip-list-ip', max: 300, windowSeconds: 600 },
  /** Səyahət xəritəm: share card images per user (web + app). */
  travelMapCard: { name: 'map-card', max: 30, windowSeconds: 600 },
  /** Public map pages and their card image, per IP. */
  travelMapPublicIp: { name: 'map-public-ip', max: 120, windowSeconds: 600 },
  api: { name: 'api', max: 120, windowSeconds: 60 },
  apiDevLogin: { name: 'api-dev-login', max: 10, windowSeconds: 600 },
} as const satisfies Record<string, LimitRule>;

export interface CounterStore {
  /** Increments the counter and returns the new value; the counter expires after `ttlSeconds`. */
  incr(key: string, ttlSeconds: number): Promise<number>;
}

/** The subset of an ioredis client we need. */
export interface RedisCounterLike {
  multi(): {
    incr(key: string): unknown;
    expire(key: string, seconds: number, mode: 'NX'): unknown;
    exec(): Promise<Array<[Error | null, unknown]> | null>;
  };
}

export class RedisCounterStore implements CounterStore {
  constructor(
    private readonly redis: RedisCounterLike,
    private readonly prefix = 'travelapp:rl:',
  ) {}

  async incr(key: string, ttlSeconds: number) {
    const tx = this.redis.multi();
    tx.incr(this.prefix + key);
    tx.expire(this.prefix + key, ttlSeconds, 'NX');
    const res = await tx.exec();
    const first = res?.[0];
    if (!first || first[0]) throw first?.[0] ?? new Error('rate limit: empty transaction');
    return Number(first[1]);
  }
}

export class MemoryCounterStore implements CounterStore {
  private readonly counters = new Map<string, { n: number; expires: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  async incr(key: string, ttlSeconds: number) {
    const t = this.now();
    const hit = this.counters.get(key);
    if (!hit || hit.expires <= t) {
      if (this.counters.size > 10_000) this.sweep(t);
      this.counters.set(key, { n: 1, expires: t + ttlSeconds * 1000 });
      return 1;
    }
    hit.n += 1;
    return hit.n;
  }

  private sweep(t: number) {
    for (const [k, v] of this.counters) if (v.expires <= t) this.counters.delete(k);
  }
}

export interface LimitResult {
  allowed: boolean;
  /** Seconds until the current window ends (upper bound), when blocked. */
  retryAfter?: number;
}

export async function checkLimit(
  store: CounterStore,
  rule: LimitRule,
  subject: string,
  now: () => number = Date.now,
): Promise<LimitResult> {
  if (!subject) return { allowed: true };
  const window = Math.floor(now() / 1000 / rule.windowSeconds);
  try {
    const n = await store.incr(`${rule.name}:${subject}:${window}`, rule.windowSeconds);
    if (n <= rule.max) return { allowed: true };
    const windowEnd = (window + 1) * rule.windowSeconds;
    return { allowed: false, retryAfter: Math.max(1, Math.ceil(windowEnd - now() / 1000)) };
  } catch {
    return { allowed: true };
  }
}
