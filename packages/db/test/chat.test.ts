import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as chat from '../src/repositories/chat';
import * as mod from '../src/repositories/moderation';
import * as plans from '../src/repositories/plans';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('chat and ratings (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `chat-${Date.now()}`;
  const u = { owner: '', m: '', x: '' };
  let planId = '';
  let reqId = '';
  const t0 = new Date('2026-12-13T10:00:00Z');

  beforeAll(async () => {
    for (const k of Object.keys(u) as (keyof typeof u)[])
      u[k] = (
        await db.user.create({ data: { email: `${tag}-${k}@example.test`, displayName: k } })
      ).id;
    const plan = await plans.createPlan(
      db,
      u.owner,
      {
        destinationCode: 'GE',
        city: 'Mestia',
        startDate: new Date('2027-01-05'),
        endDate: new Date('2027-01-10'),
        spots: 2,
        budgetUsd: null,
        description: 'Svaneti trekking, guesthouses, early starts.',
      },
      t0,
    );
    planId = plan.id;
    reqId = (await plans.requestToJoin(db, planId, u.m, 'I trek a lot, count me in', t0)).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(u) } } });
    await db.$disconnect();
  });

  it('opens only after acceptance, stores messages encrypted and tracks unread', async () => {
    expect(await chat.conversation(db, reqId, u.m)).toBeNull(); // still pending
    await plans.decideRequest(db, u.owner, reqId, true, t0);
    expect(await chat.conversation(db, reqId, u.x)).toBeNull(); // outsider

    await chat.sendMessage(db, reqId, u.m, 'Salam! Which bus do we take?', t0);
    const raw = await db.chatMessage.findFirstOrThrow({ where: { requestId: reqId } });
    expect(raw.body).not.toContain('Salam');

    const ownerView = await chat.conversation(db, reqId, u.owner);
    expect(ownerView?.messages.map((m) => [m.mine, m.body])).toEqual([
      [false, 'Salam! Which bus do we take?'],
    ]);
    expect((await chat.myConversations(db, u.owner))[0]?.unread).toBe(1);

    // Owner hasn't read it: one notice after the quiet period, then not again.
    const later = new Date(t0.getTime() + 5 * 60_000);
    const due = (await chat.chatsToNotify(db, later)).filter((d) => d.requestId === reqId);
    expect(due).toEqual([
      expect.objectContaining({ recipientId: u.owner, senderName: 'm', destinationCode: 'GE' }),
    ]);
    await chat.markChatNotified(db, reqId, u.owner, later);
    expect((await chat.chatsToNotify(db, later)).some((d) => d.requestId === reqId)).toBe(false);

    await chat.markRead(db, reqId, u.owner, later);
    expect((await chat.myConversations(db, u.owner))[0]?.unread).toBe(0);
  });

  it('becomes read-only after a block', async () => {
    await mod.blockMember(db, u.owner, u.m, t0);
    // The block closed the request, so the chat stays readable for the record but can't be used.
    const v = await chat.conversation(db, reqId, u.m);
    expect(v === null || v.access !== 'open').toBe(true);
    await expect(chat.sendMessage(db, reqId, u.m, 'hello?', t0)).rejects.toThrow();
    await mod.unblockMember(db, u.owner, u.m);
  });

  it('rates each other once after the trip', async () => {
    // Reset to an accepted request for rating (the block above declined it).
    await db.joinRequest.update({ where: { id: reqId }, data: { status: 'accepted' } });
    const during = new Date('2027-01-08');
    const after = new Date('2027-01-12');
    await expect(
      chat.rateMember(db, planId, u.m, u.owner, { stars: 5, comment: null }, during),
    ).rejects.toThrow('tooEarly');
    await chat.rateMember(db, planId, u.m, u.owner, { stars: 5, comment: 'Great guide' }, after);
    await chat.rateMember(db, planId, u.owner, u.m, { stars: 4, comment: null }, after);
    await expect(
      chat.rateMember(db, planId, u.m, u.owner, { stars: 1, comment: null }, after),
    ).rejects.toThrow('already');
    await expect(
      chat.rateMember(db, planId, u.x, u.owner, { stars: 1, comment: null }, after),
    ).rejects.toThrow('notMember');

    const s = await chat.ratingSummaries(db, [u.owner, u.m, u.x]);
    expect(s.get(u.owner)).toEqual({ average: 5, count: 1 });
    expect(s.get(u.m)).toEqual({ average: 4, count: 1 });
    expect(s.has(u.x)).toBe(false);
    const profile = await chat.memberProfile(db, u.owner);
    expect(profile?.ratingsReceived[0]?.comment).toBe('Great guide');
  });
});
