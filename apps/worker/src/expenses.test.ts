import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConsoleNotifier,
  MockCurrencyRateProvider,
  addDays,
  convertWithRate,
} from '@travelapp/core';
import { createPrismaClient, expenseRepo } from '@travelapp/db';
import { runExpenseNotices } from './expenses';

// Integration: real database, console notifier (records what would be sent).
const hasDb = !!process.env.DATABASE_URL;
const today = new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const convert: expenseRepo.ConvertFn = async (a, c, to, d) =>
  convertWithRate(a, c, to, await new MockCurrencyRateProvider().rates(d));

describe.skipIf(!hasDb)('runExpenseNotices (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `${Date.now()}`;
  const mail = (n: string) => `worker-exp-${n}-${tag}@example.test`;
  const users: Record<string, string> = {};
  let ledgerId = '';
  const pids: Record<string, string> = {};
  const notifier = new ConsoleNotifier(() => undefined);
  const to = (n: string) => notifier.sent.filter((x) => x.to === mail(n)).map((x) => x.message);
  const run = (minutes: number) =>
    runExpenseNotices({
      db,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      now: new Date(Date.now() + minutes * 60_000),
      log: () => undefined,
    });

  beforeAll(async () => {
    for (const n of ['owner', 'b', 'c', 'muted']) {
      const u = await db.user.create({
        data: {
          email: mail(n),
          displayName: n === 'owner' ? 'Nigar' : n.toUpperCase(),
          locale: 'en',
        },
      });
      users[n] = u.id;
    }
    const trip = await db.trip.create({
      data: {
        userId: users.owner ?? '',
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: day(addDays(today, 3)),
        endDate: day(addDays(today, 8)),
      },
    });
    ledgerId =
      (await expenseRepo.createLedger(db, users.owner ?? '', { tripId: trip.id }, 'AZN')) ?? '';
    const inv = await expenseRepo.createInvite(db, ledgerId, users.owner ?? '', { maxUses: 5 });
    if (!inv.ok) throw new Error('invite');
    for (const n of ['b', 'c', 'muted'])
      await expenseRepo.acceptInvite(db, users[n] ?? '', { token: inv.invite.token });
    const ctx = await expenseRepo.getLedger(db, ledgerId, users.owner ?? '');
    for (const p of ctx?.participants ?? [])
      for (const [n, id] of Object.entries(users)) if (p.userId === id) pids[n] = p.id;
    await expenseRepo.setNotify(db, ledgerId, users.muted ?? '', false);
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await db.$disconnect();
  });

  const addExpense = (description: string) =>
    expenseRepo.addExpense(
      db,
      ledgerId,
      users.owner ?? '',
      {
        payerId: pids.owner,
        amount: '30',
        currency: 'GEL',
        category: 'food',
        spentOn: today,
        description,
        participantIds: [pids.owner, pids.b, pids.c, pids.muted],
      },
      { convert },
    );

  it('one expense: B and C told once each after the 10-minute window, not the author or a muted member', async () => {
    await addExpense('Secret dinner at Ruth');
    await run(0);
    expect(to('b')).toHaveLength(0); // still inside the merge window
    await run(11);
    expect(to('b')).toHaveLength(1);
    expect(to('c')).toHaveLength(1);
    expect(to('owner')).toHaveLength(0);
    expect(to('muted')).toHaveLength(0);
    const m = to('b')[0];
    expect(m?.subject).toContain('Nigar');
    expect(m?.subject).toContain('18.94'); // 30 GEL × 0.6312 = 18.94 AZN
    expect(m?.subject).toContain('Food');
    expect(JSON.stringify(m)).not.toContain('Secret');
    expect(m?.url).toMatch(/^https:\/\/app\.test\/en\/trips\/[^/]+\/expenses$/);
    await run(30);
    expect(to('b')).toHaveLength(1); // never twice
  });

  it('three expenses within 10 minutes: one merged message', async () => {
    for (const d of ['a', 'b', 'c']) await addExpense(d);
    await run(11);
    const msgs = to('c');
    expect(msgs).toHaveLength(2);
    expect(msgs[1]?.subject).toContain('3 new expenses');
    expect(msgs[1]?.subject).toContain('Your balance');
  });

  it('settle-ups: confirm request to the receiver, then confirmed to the payer', async () => {
    const s = await expenseRepo.createSettlement(db, ledgerId, users.b ?? '', {
      fromId: pids.b,
      toId: pids.owner,
      amount: '5',
    });
    await run(0);
    const ask = to('owner').at(-1);
    expect(ask?.subject).toContain('B marked that they paid you 5.00');
    await expenseRepo.decideSettlement(db, ledgerId, s.id, users.owner ?? '', 'confirm');
    await run(0);
    expect(to('b').at(-1)?.subject).toContain('Nigar confirmed your payment of 5.00');
  });
});
