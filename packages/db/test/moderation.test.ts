import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as mod from '../src/repositories/moderation';
import * as plans from '../src/repositories/plans';
import { trustFacts } from '../src/repositories/buddy';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('moderation (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const now = new Date('2026-12-13T10:00:00Z');
  const tag = `mod-${Date.now()}`;
  const u = { owner: '', a: '', b: '', c: '' };
  const input = {
    destinationCode: 'AM',
    city: 'Yerevan',
    startDate: new Date('2027-02-10'),
    endDate: new Date('2027-02-14'),
    spots: 2,
    budgetUsd: 400,
    description: 'Old town walks, Garni and Geghard, budget hostels.',
  };
  const listedFor = async (viewer: string, planId: string) =>
    (
      await plans.listPlans(
        db,
        { destination: 'AM', hideOwners: await mod.blockedEitherWay(db, viewer) },
        now,
      )
    ).items.some((p) => p.id === planId);
  const report = (reason: 'scam' | 'harassment' = 'scam') => ({
    reason,
    details: null,
    block: false,
  });

  beforeAll(async () => {
    for (const k of Object.keys(u) as (keyof typeof u)[])
      u[k] = (
        await db.user.create({ data: { email: `${tag}-${k}@example.test`, displayName: k } })
      ).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(u) } } });
    await db.$disconnect();
  });

  it('blocking hides plans both ways, stops requests and quietly ends open ones', async () => {
    const plan = await plans.createPlan(db, u.owner, input, now);
    const req = await plans.requestToJoin(db, plan.id, u.a, 'Hello, may I join?', now);
    await plans.decideRequest(db, u.owner, req.id, true, now);

    await mod.blockMember(db, u.owner, u.a, now);
    const after = await db.joinRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(after.status).toBe('declined');
    expect(after.requesterNotifiedAt).not.toBeNull(); // no "declined" message reveals the block
    expect(await listedFor(u.a, plan.id)).toBe(false);
    expect(await listedFor(u.b, plan.id)).toBe(true);
    await expect(plans.requestToJoin(db, plan.id, u.a, 'Trying again!!', now)).rejects.toThrow(
      'notFound',
    );
    await expect(mod.blockMember(db, u.a, u.a, now)).rejects.toThrow('self');

    await mod.unblockMember(db, u.owner, u.a);
    expect(await listedFor(u.a, plan.id)).toBe(true);
  });

  it('files one open report per reporter and hides a plan after three reporters', async () => {
    const plan = await plans.createPlan(db, u.owner, { ...input, city: 'Gyumri' }, now);
    const t = { userId: u.owner, planId: plan.id };
    const r1 = await mod.createReport(db, u.a, t, report(), now);
    const again = await mod.createReport(db, u.a, t, report('harassment'), now);
    expect(again.id).toBe(r1.id);
    await mod.createReport(db, u.b, t, report(), now);
    expect((await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } })).hiddenAt).toBeNull();
    await mod.createReport(db, u.c, t, { ...report(), block: true }, now);
    const hidden = await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } });
    expect(hidden.hiddenReason).toBe('auto');
    expect(await listedFor(u.b, plan.id)).toBe(false);
    expect(await mod.isBlockedEitherWay(db, u.c, u.owner)).toBe(true);
    // A plan can't be reported against someone who doesn't own it.
    await expect(
      mod.createReport(db, u.a, { userId: u.b, planId: plan.id }, report(), now),
    ).rejects.toThrow('notFound');
    // The planner can report someone who asked to join; that report isn't held against the plan.
    await plans.requestToJoin(db, plan.id, u.b, 'Hi, I would like to join', now).catch(() => null);
    const fromOwner = await mod
      .createReport(db, u.owner, { userId: u.a, planId: plan.id }, report(), now)
      .catch((e: Error) => e.message);
    expect(fromOwner).toContain('notFound'); // u.a never asked to join this plan

    await mod.adminUnhidePlan(db, plan.id);
    expect((await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } })).hiddenAt).toBeNull();
    await mod.adminResolveReport(db, r1.id, 'hide_plan', 'Confirmed spam', now);
    expect((await db.tripPlan.findUniqueOrThrow({ where: { id: plan.id } })).hiddenReason).toBe(
      'admin',
    );
    await expect(mod.adminResolveReport(db, r1.id, 'dismiss', 'again', now)).rejects.toThrow(
      'resolved',
    );
  });

  it('suspension removes the member from buddy features until lifted', async () => {
    const plan = await plans.createPlan(db, u.b, { ...input, city: 'Dilijan' }, now);
    const pending = await plans.requestToJoin(db, plan.id, u.c, 'Can I come along?', now);
    const ownPlan = await plans.createPlan(db, u.c, { ...input, city: 'Sevan' }, now);
    // The planner reports the member who asked to join: kept on the member, not on the plan.
    const r = await mod.createReport(db, u.b, { userId: u.c, planId: plan.id }, report(), now);
    expect(r.planId).toBeNull();

    await mod.adminResolveReport(db, r.id, 'suspend', 'Scam attempts', now);
    expect((await trustFacts(db, u.c)).suspended).toBe(true);
    expect((await db.joinRequest.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe(
      'cancelled',
    );
    expect(await listedFor(u.a, ownPlan.id)).toBe(false);
    expect((await mod.adminReportCounts(db)).actioned).toBeGreaterThanOrEqual(1);

    await mod.liftSuspension(db, u.c);
    expect((await trustFacts(db, u.c)).suspended).toBe(false);
    expect(await listedFor(u.a, ownPlan.id)).toBe(true);
  });
});
