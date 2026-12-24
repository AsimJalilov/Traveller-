import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BillingEvent } from '@travelapp/core/billing';
import { AlertLimitError, alertRepo, billingRepo, createPrismaClient } from '../src/index';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('billing repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `billing-${Date.now()}`;
  let userId = '';
  const now = new Date('2026-12-13T12:00:00Z');
  const ev = (o: Partial<BillingEvent>): BillingEvent => ({
    eventId: `${tag}-e1`,
    userId,
    externalId: `${tag}-sub1`,
    customerId: null,
    period: 'monthly',
    status: 'active',
    currentPeriodEnd: new Date('2027-01-13T12:00:00Z'),
    cancelAtPeriodEnd: false,
    ...o,
  });

  beforeAll(async () => {
    userId = (await db.user.create({ data: { email: `${tag}@example.test` } })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.billingEventLog.deleteMany({ where: { eventId: { startsWith: tag } } });
    await db.$disconnect();
  });

  it('applies events once and drives entitlements', async () => {
    expect((await billingRepo.entitlements(db, userId, now)).premium).toBe(false);
    expect(await billingRepo.applyEvent(db, 'mock', ev({}))).toBe(true);
    expect(await billingRepo.applyEvent(db, 'mock', ev({ status: 'expired' }))).toBe(false); // same event id
    expect((await billingRepo.entitlements(db, userId, now)).premium).toBe(true);

    // An old subscription ending doesn't end a newer one.
    await billingRepo.applyEvent(
      db,
      'mock',
      ev({ eventId: `${tag}-e2`, externalId: `${tag}-sub2` }),
    );
    expect(
      await billingRepo.applyEvent(db, 'mock', ev({ eventId: `${tag}-e3`, status: 'expired' })),
    ).toBe(false);
    expect((await billingRepo.getSubscription(db, userId))?.externalId).toBe(`${tag}-sub2`);

    await billingRepo.setCancelAtPeriodEnd(db, userId, true);
    expect(await billingRepo.renewingSubscription(db, userId)).toBeNull();
    expect((await billingRepo.entitlements(db, userId, now)).premium).toBe(true);
    // After the period ends Premium is gone.
    expect((await billingRepo.entitlements(db, userId, new Date('2027-02-01'))).premium).toBe(
      false,
    );

    // Events for unknown users are recorded but change nothing.
    expect(
      await billingRepo.applyEvent(db, 'mock', ev({ eventId: `${tag}-e4`, userId: 'nobody' })),
    ).toBe(false);
  });

  it("checks Premium members' alerts more often", async () => {
    const free = await db.user.create({ data: { email: `${tag}-free@example.test` } });
    try {
      const make = (uid: string) =>
        alertRepo.createAlert(db, uid, {
          origin: 'GYD',
          destination: 'TBS',
          countryCode: 'GE',
          departFrom: '2027-03-01',
          departTo: '2027-03-10',
          nights: 3,
          maxPrice: 100,
          dropPercent: 10,
          notifyRise: false,
          channels: ['email' as const],
        });
      const [pa, fa] = [await make(userId), await make(free.id)];
      const twoHoursAgo = new Date(now.getTime() - 2 * 3_600_000);
      await db.priceAlert.updateMany({
        where: { id: { in: [pa.id, fa.id] } },
        data: { lastCheckedAt: twoHoursAgo },
      });
      await billingRepo.applyEvent(
        db,
        'mock',
        ev({ eventId: `${tag}-e5`, externalId: `${tag}-sub3` }),
      );
      const due = (await alertRepo.dueAlerts(db, 6, now, 1000, 1)).map((a) => a.id);
      expect(due).toContain(pa.id);
      expect(due).not.toContain(fa.id);
      await expect(alertRepo.createAlert(db, free.id, {} as never, 1)).rejects.toThrow(
        AlertLimitError,
      );
    } finally {
      await db.user.delete({ where: { id: free.id } });
    }
  });
});
