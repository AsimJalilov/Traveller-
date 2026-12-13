import { entitlementsFor, type BillingEvent } from '@travelapp/core/billing';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

export function getSubscription(db: Db, userId: string) {
  return db.subscription.findUnique({ where: { userId } });
}

/** What the user's current plan allows. */
export async function entitlements(db: Db, userId: string, now = new Date()) {
  return entitlementsFor(await getSubscription(db, userId), now);
}

/**
 * Applies a verified provider event once. A newer subscription replaces an older one (e.g. the
 * user subscribed again after it expired); events about an older one are ignored.
 * Returns false when the event was already applied or is stale.
 */
export async function applyEvent(db: Db, provider: string, e: BillingEvent) {
  try {
    return await db.$transaction(async (tx) => {
      await tx.billingEventLog.create({ data: { provider, eventId: e.eventId, userId: e.userId } });
      const user = await tx.user.findUnique({ where: { id: e.userId }, select: { id: true } });
      if (!user) return false;
      const current = await tx.subscription.findUnique({ where: { userId: e.userId } });
      if (
        current &&
        current.externalId !== e.externalId &&
        current.status !== 'expired' &&
        e.status === 'expired'
      )
        return false; // an old subscription ending must not end the new one
      const data = {
        provider,
        externalId: e.externalId,
        customerId: e.customerId,
        period: e.period,
        status: e.status,
        currentPeriodEnd: e.currentPeriodEnd,
        cancelAtPeriodEnd: e.cancelAtPeriodEnd,
      };
      await tx.subscription.upsert({
        where: { userId: e.userId },
        create: { userId: e.userId, ...data },
        update: data,
      });
      return true;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
    throw err;
  }
}

/** Records a cancel/resume the user asked for, after the provider accepted it. */
export function setCancelAtPeriodEnd(db: Db, userId: string, cancel: boolean) {
  return db.subscription.updateMany({
    where: { userId, status: { in: ['active', 'canceled'] } },
    data: { cancelAtPeriodEnd: cancel, status: cancel ? 'canceled' : 'active' },
  });
}

/** Subscriptions that still renew: they must be stopped before an account is deleted. */
export function renewingSubscription(db: Db, userId: string) {
  return db.subscription.findFirst({
    where: { userId, status: { in: ['active', 'past_due'] }, cancelAtPeriodEnd: false },
  });
}

export function markExpired(db: Db, userId: string) {
  return db.subscription.updateMany({ where: { userId }, data: { status: 'expired' } });
}

/** Filter for users whose Premium is in force at `now` (mirrors isPremiumActive). */
export function premiumUserWhere(now: Date, graceDays = 3): Prisma.UserWhereInput {
  return {
    subscription: {
      is: {
        OR: [
          { status: { in: ['active', 'canceled'] }, currentPeriodEnd: { gt: now } },
          {
            status: 'past_due',
            currentPeriodEnd: { gt: new Date(now.getTime() - graceDays * 86_400_000) },
          },
        ],
      },
    },
  };
}
