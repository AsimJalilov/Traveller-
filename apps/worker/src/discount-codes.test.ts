import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConsoleNotifier,
  addDays,
  discountToday,
  validateDiscountCodeInput,
} from '@travelapp/core';
import { createPrismaClient, discountCodeRepo } from '@travelapp/db';
import { runDiscountCodeDaily, runDiscountCodeNotices } from './discount-codes';

// Integration: real database, console notifier (records what would be sent).
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('discount-code jobs (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now().toString(36);
  const mail = (n: string) => `worker-dc-${n}-${tag}@example.test`;
  const users: Record<string, string> = {};
  const notifier = new ConsoleNotifier(() => undefined);
  const to = (n: string) => notifier.sent.filter((x) => x.to === mail(n)).map((x) => x.message);
  const today = discountToday();
  const SECRET = `SECRET${tag}`.toUpperCase();

  const post = async (over: Record<string, unknown> = {}) => {
    const r = validateDiscountCodeInput({
      category: 'hotel',
      brand: 'Booking',
      code: `${SECRET}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(),
      validUntil: addDays(today, 30),
      percent: 10,
      conditions: 'Yalnız ilk bron üçün keçərlidir',
      kind: 'public',
      declarations: ['transferable', 'notPaid', 'free'],
      ...over,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    await db.discountCode.updateMany({
      where: { ownerId: users.poster },
      data: { createdAt: new Date(Date.now() - 3 * 86_400_000) },
    });
    return discountCodeRepo.createCode(db, users.poster ?? '', r.data, { acceptTerms: true });
  };
  const run = (now = new Date()) =>
    runDiscountCodeNotices({
      db,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      now,
      log: () => undefined,
    });

  beforeAll(async () => {
    for (const n of ['poster', 'a', 'b']) {
      const u = await db.user.create({ data: { email: mail(n) } });
      users[n] = u.id;
      await db.verifiedPhone.create({
        data: { userId: u.id, phone: `enc-${n}-${tag}`, phoneHash: `w-dc-${n}-${tag}` },
      });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await db.$disconnect();
  });

  it('approved notice names brand and percent, never the code, and links to mine', async () => {
    const c = await post();
    await discountCodeRepo.adminApprove(db, c.id);
    await run();
    const msgs = to('poster');
    expect(msgs).toHaveLength(1);
    expect(msgs[0]?.subject).toContain('Booking');
    expect(JSON.stringify(msgs)).not.toContain(SECRET);
    expect(msgs[0]?.url).toBe(`https://app.test/az/discount-codes/mine?highlight=${c.id}`);
    await run();
    expect(to('poster')).toHaveLength(1);
  });

  it('claimed notices are merged and sent at most once per day', async () => {
    const before = to('poster').length;
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const c = await post({ kind: 'single_use' });
      await db.discountCode.update({
        where: { id: c.id },
        data: { status: 'published', publishedAt: new Date() },
      });
      ids.push(c.id);
    }
    await discountCodeRepo.claimCode(db, ids[0] ?? '', users.a ?? '');
    await discountCodeRepo.claimCode(db, ids[1] ?? '', users.b ?? '');
    const s = await run();
    const msgs = to('poster').slice(before);
    expect(msgs).toHaveLength(1);
    expect(s.notified).toBe(1);
    expect(JSON.stringify(msgs)).not.toContain(SECRET);
    // A third claim the same day waits for tomorrow.
    const c3 = await post({ kind: 'single_use' });
    await db.discountCode.update({
      where: { id: c3.id },
      data: { status: 'published', publishedAt: new Date() },
    });
    await discountCodeRepo.claimCode(db, c3.id, users.a ?? '');
    expect((await run()).waiting).toBe(1);
    expect(to('poster').slice(before)).toHaveLength(1);
    expect((await run(new Date(Date.now() + 86_400_000))).notified).toBe(1);
  });

  it('daily job: expires past codes and queues one expiring notice for a worked code', async () => {
    const soon = await post({ validUntil: addDays(today, 3) });
    await db.discountCode.update({
      where: { id: soon.id },
      data: { status: 'published', publishedAt: new Date() },
    });
    await discountCodeRepo.revealCode(db, soon.id, users.a ?? '');
    await discountCodeRepo.setFeedback(db, soon.id, users.a ?? '', 'worked');
    const old = await post();
    await db.discountCode.update({
      where: { id: old.id },
      data: { status: 'published', validUntil: new Date(`${addDays(today, -1)}T00:00:00Z`) },
    });
    const r = await runDiscountCodeDaily({ db });
    expect(r.expired).toBeGreaterThanOrEqual(1);
    expect(r.expiringQueued).toBeGreaterThanOrEqual(1);
    expect((await db.discountCode.findUniqueOrThrow({ where: { id: old.id } })).status).toBe(
      'expired',
    );
    await runDiscountCodeDaily({ db });
    expect(
      await db.discountCodeNotice.count({ where: { codeId: soon.id, kind: 'expiring' } }),
    ).toBe(1);
  });
});
