import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NotificationMessage, Notifier, Recipient } from '@travelapp/core';
import { createPrismaClient, planRepo } from '@travelapp/db';
import { runBuddyNotifications } from './buddy';

const hasDb = !!process.env.DATABASE_URL;

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: { to: string | null; m: NotificationMessage }[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, m });
  }
}

describe.skipIf(!hasDb)('buddy notifications (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `worker-buddy-${Date.now()}`;
  const email = (who: string) => `${tag}-${who}@example.test`;
  const users = { owner: '', ana: '', bob: '' };
  let planId = '';
  const mineOnly = (r: Recorder) => r.sent.filter((s) => s.to?.startsWith(tag));

  beforeAll(async () => {
    for (const [who, locale] of [
      ['owner', 'en'],
      ['ana', 'az'],
      ['bob', 'ru'],
    ] as const) {
      const u = await db.user.create({
        data: { email: email(who), locale, displayName: who === 'owner' ? 'Olga' : who },
      });
      users[who] = u.id;
    }
    const start = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 4, 10));
    const plan = await planRepo.createPlan(db, users.owner, {
      destinationCode: 'GE',
      city: 'Tbilisi',
      startDate: start,
      endDate: new Date(start.getTime() + 5 * 86_400_000),
      spots: 2,
      budgetUsd: 500,
      description: 'Hiking and food in Tbilisi, budget hostels.',
    });
    planId = plan.id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await db.$disconnect();
  });

  it('tells the planner about new requests and requesters about answers, once', async () => {
    const ana = await planRepo.requestToJoin(db, planId, users.ana, 'Hi, I love hiking too!');
    const bob = await planRepo.requestToJoin(db, planId, users.bob, 'Hello, can I join you?');
    // Bob is declined before the worker runs: the planner already knows, Bob hears "no".
    await planRepo.decideRequest(db, users.owner, bob.id, false);

    const first = new Recorder();
    const deps = { db, notifiers: [first], siteUrl: 'https://app.example', log: () => {} };
    await runBuddyNotifications(deps);
    const sent1 = mineOnly(first);
    expect(sent1).toHaveLength(2);
    const toOwner = sent1.find((s) => s.to === email('owner'));
    expect(toOwner?.m.subject).toBe('ana wants to join your Georgia trip');
    expect(toOwner?.m.url).toBe(`https://app.example/en/buddy/plans/${planId}`);
    const toBob = sent1.find((s) => s.to === email('bob'));
    expect(toBob?.m.subject).toContain('не принята');
    expect(toBob?.m.url).toContain('/ru/buddy/plans/');

    await planRepo.decideRequest(db, users.owner, ana.id, true);
    const second = new Recorder();
    await runBuddyNotifications({ ...deps, notifiers: [second] });
    const sent2 = mineOnly(second);
    expect(sent2).toHaveLength(1);
    expect(sent2[0]?.to).toBe(email('ana'));
    expect(sent2[0]?.m.subject).toContain('qəbul edildi');

    const third = new Recorder();
    await runBuddyNotifications({ ...deps, notifiers: [third] });
    expect(mineOnly(third)).toHaveLength(0);
  });
});
