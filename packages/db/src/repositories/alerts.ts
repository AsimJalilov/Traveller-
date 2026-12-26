import { decryptChatId, decryptPushTargets } from '../crypto';
import { premiumUserWhere } from './billing';
import {
  ADVICE_WINDOW,
  MAX_ACTIVE_ALERTS,
  ROUTE_RULE,
  cached,
  routeLateRise,
  routeRuleCacheKey,
  type BuyAdviceState,
  type Cache,
  type RouteLateRise,
  type AlertInput,
  type AlertRecord,
  type AlertStore,
  type Channel,
  type FlightQuote,
} from '@travelapp/core';
import type { PriceAlert, PrismaClient, PushSubscription, User } from '../generated/prisma/client';

type Db = PrismaClient;

export class AlertLimitError extends Error {
  constructor(readonly limit = MAX_ACTIVE_ALERTS) {
    super(`At most ${limit} active alerts`);
    this.name = 'AlertLimitError';
  }
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export async function createAlert(
  db: Db,
  userId: string,
  input: AlertInput,
  limit = MAX_ACTIVE_ALERTS,
) {
  return db.$transaction(async (tx) => {
    const active = await tx.priceAlert.count({ where: { userId, active: true, tripId: null } });
    if (active >= limit) throw new AlertLimitError(limit);
    return tx.priceAlert.create({
      data: {
        userId,
        origin: input.origin,
        destination: input.destination,
        countryCode: input.countryCode ?? null,
        departFrom: day(input.departFrom),
        departTo: day(input.departTo),
        nights: input.nights,
        maxPriceCents: Math.round(input.maxPrice * 100),
        dropPercent: input.dropPercent,
        notifyRise: input.dropPercent !== null && input.notifyRise,
        channels: input.channels,
      },
    });
  });
}

/** All of a user's alerts, active first, newest first. */
/** The user's alerts with their latest checks (newest first), enough for the price trend. */
export function listAlerts(db: Db, userId: string, recentChecks = 30) {
  // Trip price watches (Səfərlərim) are hidden: they live on the trip page.
  return db.priceAlert.findMany({
    where: { userId, tripId: null },
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    include: {
      snapshots: {
        orderBy: { capturedAt: 'desc' },
        take: recentChecks,
        select: {
          priceCents: true,
          currency: true,
          departDate: true,
          returnDate: true,
          capturedAt: true,
        },
      },
    },
  });
}

/** Alert with its history — only if it belongs to the user. */
export function getAlert(db: Db, userId: string, id: string, historyLimit = 120) {
  return db.priceAlert
    .findFirst({
      where: { id, userId, tripId: null },
      include: { snapshots: { orderBy: { capturedAt: 'desc' }, take: historyLimit } },
    })
    .then((a) => (a ? { ...a, snapshots: a.snapshots.reverse() } : null));
}

export async function setAlertActive(
  db: Db,
  userId: string,
  id: string,
  active: boolean,
  limit = MAX_ACTIVE_ALERTS,
) {
  if (active) {
    const count = await db.priceAlert.count({
      where: { userId, active: true, tripId: null, NOT: { id } },
    });
    if (count >= limit) throw new AlertLimitError(limit);
  }
  const r = await db.priceAlert.updateMany({
    where: { id, userId, tripId: null },
    data: { active },
  });
  return r.count === 1;
}

export async function deleteAlert(db: Db, userId: string, id: string) {
  const r = await db.priceAlert.deleteMany({ where: { id, userId, tripId: null } });
  return r.count === 1;
}

/** Active alerts not checked within the interval, oldest check first. */
/**
 * Active alerts due for a check: every `intervalHours`, or every `premiumHours` for users whose
 * Premium is in force.
 */
export function dueAlerts(
  db: Db,
  intervalHours: number,
  now = new Date(),
  limit = 200,
  premiumHours = intervalHours,
) {
  // 10% slack so a job that runs slightly early does not skip alerts.
  const cut = (h: number) => new Date(now.getTime() - h * 3_600_000 * 0.9);
  return db.priceAlert.findMany({
    where: {
      active: true,
      // Trip price watches run on their own schedule (worker trips job, every 3–4 days).
      tripId: null,
      OR: [
        { lastCheckedAt: null },
        { lastCheckedAt: { lt: cut(intervalHours) } },
        ...(premiumHours < intervalHours
          ? [{ lastCheckedAt: { lt: cut(premiumHours) }, user: premiumUserWhere(now) }]
          : []),
      ],
    },
    orderBy: [{ lastCheckedAt: { sort: 'asc', nulls: 'first' } }],
    take: limit,
    include: { user: { include: { pushSubscriptions: true } } },
  });
}

export function toAlertRecord(
  a: PriceAlert,
  user: Pick<User, 'email' | 'telegramChatId' | 'deletedAt'> & {
    pushSubscriptions?: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>[];
  },
): AlertRecord {
  return {
    id: a.id,
    origin: a.origin,
    destination: a.destination,
    departFrom: isoDay(a.departFrom),
    departTo: isoDay(a.departTo),
    nights: a.nights,
    maxPriceCents: a.maxPriceCents,
    currency: a.currency,
    dropPercent: a.dropPercent,
    notifyRise: a.notifyRise,
    channels: a.channels as Channel[],
    lastNotifiedAt: a.lastNotifiedAt,
    lastNotifiedPriceCents: a.lastNotifiedPriceCents,
    recipient: {
      email: user.deletedAt ? null : user.email,
      telegramChatId: user.deletedAt ? null : decryptChatId(user.telegramChatId),
      pushSubscriptions: user.deletedAt ? [] : decryptPushTargets(user.pushSubscriptions ?? []),
    },
  };
}

export class PrismaAlertStore implements AlertStore {
  constructor(private readonly db: Db) {}

  async baselinePrice(alertId: string) {
    const first = await this.db.priceSnapshot.findFirst({
      where: { alertId, priceCents: { not: null } },
      orderBy: { capturedAt: 'asc' },
      select: { priceCents: true },
    });
    return first?.priceCents ?? null;
  }

  async recordCheck(alertId: string, quote: FlightQuote | null, provider: string, at: Date) {
    const price = quote?.pricePerPersonCents ?? null;
    await this.db.$transaction(async (tx) => {
      const alert = await tx.priceAlert.findUnique({
        where: { id: alertId },
        select: { lowestPriceCents: true, currency: true },
      });
      if (!alert) return; // deleted meanwhile
      await tx.priceSnapshot.create({
        data: {
          alertId,
          priceCents: price,
          currency: quote?.currency ?? alert.currency,
          provider,
          departDate: quote ? day(quote.departDate) : null,
          returnDate: quote ? day(quote.returnDate) : null,
          capturedAt: at,
        },
      });
      await tx.priceAlert.update({
        where: { id: alertId },
        data: {
          lastCheckedAt: at,
          lastPriceCents: price,
          ...(price !== null && (alert.lowestPriceCents === null || price < alert.lowestPriceCents)
            ? { lowestPriceCents: price }
            : {}),
        },
      });
    });
  }

  async recordNotified(alertId: string, priceCents: number, at: Date) {
    await this.db.priceAlert.updateMany({
      where: { id: alertId },
      data: { lastNotifiedAt: at, lastNotifiedPriceCents: priceCents },
    });
  }

  async deactivate(alertId: string) {
    await this.db.priceAlert.updateMany({ where: { id: alertId }, data: { active: false } });
  }
}

// ---------- "When to buy" (Bilet alma vaxtı) ----------

/** The advice window of one alert (newest 30 checks within 30 days); filter with `adviceWindow`. */
export function adviceChecks(db: Db, alertId: string, now = new Date()) {
  return db.priceSnapshot.findMany({
    where: {
      alertId,
      capturedAt: { gte: new Date(now.getTime() - ADVICE_WINDOW.days * 86_400_000) },
    },
    orderBy: { capturedAt: 'desc' },
    take: ADVICE_WINDOW.checks,
    select: { priceCents: true, currency: true, capturedAt: true, departDate: true },
  });
}

/**
 * Priced checks on one route (any user, any nights) since `since`, in one currency, for the
 * route rule. Prices and dates only: never the alert or who watches it.
 */
export async function routeSnapshots(
  db: Db,
  origin: string,
  destination: string,
  since: Date,
  currency: string,
) {
  const rows = await db.priceSnapshot.findMany({
    where: {
      capturedAt: { gte: since },
      currency,
      priceCents: { not: null },
      departDate: { not: null },
      alert: { origin, destination },
    },
    select: { priceCents: true, capturedAt: true, departDate: true },
    take: 20_000,
  });
  return rows.flatMap((r) =>
    r.priceCents !== null && r.departDate
      ? [{ priceCents: r.priceCents, capturedAt: r.capturedAt, departDate: r.departDate }]
      : [],
  );
}

/** Route rule result, cached 24 h; any failure reads as "not supported" (null). */
export async function loadRouteLateRise(
  db: Db,
  cache: Cache | undefined,
  route: { origin: string; destination: string; currency: string },
  now = new Date(),
): Promise<RouteLateRise | null> {
  try {
    return await cached(
      cache,
      routeRuleCacheKey(route.origin, route.destination, route.currency),
      ROUTE_RULE.cacheSeconds,
      async () =>
        routeLateRise(
          await routeSnapshots(
            db,
            route.origin,
            route.destination,
            new Date(now.getTime() - ROUTE_RULE.lookbackDays * 86_400_000),
            route.currency,
          ),
        ),
    );
  } catch {
    return null;
  }
}

/** Stores the last advice state the worker saw (and when the buy message was sent). */
export async function recordBuyAdvice(
  db: Db,
  alertId: string,
  state: BuyAdviceState | null,
  notifiedAt?: Date,
) {
  await db.priceAlert.updateMany({
    where: { id: alertId },
    data: { buyAdviceState: state, ...(notifiedAt ? { buyAdviceNotifiedAt: notifiedAt } : {}) },
  });
}

/** The "tell me when it's a good time to buy" switch (owner only; any plan). */
export async function setNotifyBuyAdvice(db: Db, userId: string, id: string, on: boolean) {
  const r = await db.priceAlert.updateMany({
    where: { id, userId, tripId: null },
    data: { notifyBuyAdvice: on },
  });
  return r.count === 1;
}

/** A trip's hidden price watch with its advice window (null when the trip has none). */
export function getTripWatch(db: Db, tripId: string, now = new Date()) {
  return db.priceAlert.findUnique({
    where: { tripId },
    include: {
      snapshots: {
        where: {
          capturedAt: { gte: new Date(now.getTime() - ADVICE_WINDOW.days * 86_400_000) },
        },
        orderBy: { capturedAt: 'desc' },
        take: ADVICE_WINDOW.checks,
      },
    },
  });
}
