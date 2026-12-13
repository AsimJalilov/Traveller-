import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as plans from '../src/repositories/plans';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('trip plans (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });
  const now = new Date('2026-12-13T10:00:00Z');
  const input = {
    destinationCode: 'GE',
    city: 'Tbilisi',
    startDate: new Date('2027-01-10'),
    endDate: new Date('2027-01-15'),
    spots: 1,
    budgetUsd: 500,
    description: 'Hiking in Kazbegi, wine in Kakheti, slow mornings.',
  };

  it('runs a request from ask to accept, fills the plan and reopens it on cancel', async () => {
    const [owner, a, b] = await Promise.all(
      ['o', 'a', 'b'].map((x) =>
        db.user.create({
          data: { email: `plan-${x}-${Date.now()}@example.test`, displayName: `U${x}` },
        }),
      ),
    );
    if (!owner || !a || !b) throw new Error('users');
    ids.push(owner.id, a.id, b.id);

    const plan = await plans.createPlan(db, owner.id, input, now);
    const listed = await plans.listPlans(db, { destination: 'GE', month: '2027-01' }, now);
    expect(listed.items.some((p) => p.id === plan.id)).toBe(true);
    expect(
      (await plans.listPlans(db, { destination: 'GE', month: '2027-03' }, now)).items.some(
        (p) => p.id === plan.id,
      ),
    ).toBe(false);

    await expect(
      plans.requestToJoin(db, plan.id, owner.id, 'my own trip', now),
    ).rejects.toMatchObject({ code: 'own' });
    const ra = await plans.requestToJoin(db, plan.id, a.id, 'I love hiking too!', now);
    await expect(plans.requestToJoin(db, plan.id, a.id, 'again please', now)).rejects.toMatchObject(
      { code: 'already' },
    );
    const rb = await plans.requestToJoin(db, plan.id, b.id, 'Count me in, please.', now);

    // Only the owner decides.
    await expect(plans.decideRequest(db, a.id, rb.id, true, now)).rejects.toMatchObject({
      code: 'notFound',
    });
    await plans.decideRequest(db, owner.id, ra.id, true, now);
    expect((await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } })).status).toBe('full');
    await expect(plans.decideRequest(db, owner.id, rb.id, true, now)).rejects.toMatchObject({
      code: 'closed',
    });

    // Notification queues
    const announce = await plans.requestsToAnnounce(db, 500);
    expect(announce.filter((r) => r.planId === plan.id)).toHaveLength(2);
    const decided = await plans.decisionsToAnnounce(db, 500);
    expect(decided.find((r) => r.id === ra.id)?.status).toBe('accepted');

    // Contacts: name, email, phone (none verified here)
    expect(await plans.contactCard(db, owner.id)).toMatchObject({
      displayName: 'Uo',
      email: owner.email,
      phone: null,
    });

    // Accepted member withdraws → plan opens again, b can now be accepted.
    await plans.cancelRequest(db, a.id, ra.id);
    expect((await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } })).status).toBe('open');
    await plans.decideRequest(db, owner.id, rb.id, false, now);
    expect((await db.joinRequest.findUniqueOrThrow({ where: { id: rb.id } })).status).toBe(
      'declined',
    );

    // Closing declines what's pending.
    const plan2 = await plans.createPlan(db, owner.id, { ...input, destinationCode: 'TR' }, now);
    const rc = await plans.requestToJoin(db, plan2.id, a.id, 'Istanbul sounds great!', now);
    await plans.closePlan(db, owner.id, plan2.id, now);
    expect((await db.joinRequest.findUniqueOrThrow({ where: { id: rc.id } })).status).toBe(
      'declined',
    );
    await expect(plans.closePlan(db, a.id, plan.id, now)).rejects.toMatchObject({
      code: 'notFound',
    });
  });

  it('limits open plans per member', async () => {
    const u = await db.user.create({ data: { email: `plan-limit-${Date.now()}@example.test` } });
    ids.push(u.id);
    for (let i = 0; i < 5; i++) await plans.createPlan(db, u.id, input, now);
    await expect(plans.createPlan(db, u.id, input, now)).rejects.toBeInstanceOf(
      plans.PlanLimitError,
    );
  });
});
