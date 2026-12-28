import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConsoleNotifier, validateTravelTipInput } from '@travelapp/core';
import { createPrismaClient, travelTipRepo } from '@travelapp/db';
import { runTravelTipNotices, runTravelTipsPurge } from './travel-tips';

// Integration: real database, console notifier (records what would be sent).
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('travel tip jobs (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now().toString(36);
  const mail = (n: string) => `worker-tt-${n}-${tag}@example.test`;
  const users: Record<string, string> = {};
  const notifier = new ConsoleNotifier(() => undefined);
  const to = (n: string) => notifier.sent.filter((x) => x.to === mail(n)).map((x) => x.message);
  const words = Array.from({ length: 160 }, (_, i) => `metro${i}`).join(' ');

  const post = async (title: string) => {
    const r = validateTravelTipInput({
      countryCode: 'FR',
      city: 'Paris',
      category: 'transport',
      title,
      body: `Navigo kartı ilə metro ucuzdur. ${words}`,
      visitedMonth: '2026-10',
      language: 'az',
      declarations: ['ownExperience', 'noPersonalData'],
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return travelTipRepo.createTip(db, users.author ?? '', r.value, {
      topicCheckedBy: 'keywords',
      acceptTerms: true,
    });
  };
  const run = () =>
    runTravelTipNotices({
      db,
      notifiers: [notifier],
      siteUrl: 'https://app.test',
      log: () => undefined,
    });

  beforeAll(async () => {
    for (const n of ['author', 'a', 'b', 'c']) {
      const u = await db.user.create({
        data: { email: mail(n), displayName: `W ${n}`, locale: n === 'author' ? 'en' : 'az' },
      });
      users[n] = u.id;
      await db.verifiedPhone.create({
        data: { userId: u.id, phone: `enc-${n}-${tag}`, phoneHash: `w-tt-${n}-${tag}` },
      });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await db.$disconnect();
  });

  it('tells the author once, in their language, when reports hide the tip and when restored', async () => {
    const { id } = await post(`Hidden ${tag}`);
    for (const n of ['a', 'b', 'c'])
      await travelTipRepo.reportTip(db, id, users[n] ?? '', {
        reason: 'wrong_info',
        details: null,
      });
    await run();
    const sent = to('author');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toContain(`Hidden ${tag}`);
    expect(sent[0]?.subject).toMatch(/reports/i);
    expect(sent[0]?.url).toBe('https://app.test/en/tips/mine');
    await run();
    expect(to('author')).toHaveLength(1);

    await travelTipRepo.adminDismiss(db, id, null);
    await travelTipRepo.adminHide(db, id, 'dangerous', null);
    await run();
    const all = to('author');
    expect(all).toHaveLength(3);
    expect(all[2]?.subject).toContain(`Hidden ${tag}`);
  });

  it('purges hidden tips after 180 days and leaves newer ones', async () => {
    const old = await post(`Old ${tag}`);
    const fresh = await post(`Fresh ${tag}`);
    await db.travelTip.updateMany({
      where: { id: { in: [old.id, fresh.id] } },
      data: { status: 'hidden', statusReason: 'auto' },
    });
    await db.travelTip.update({
      where: { id: old.id },
      data: { statusChangedAt: new Date(Date.now() - 181 * 86_400_000) },
    });
    const r = await runTravelTipsPurge({ db });
    expect(r.purged).toBeGreaterThanOrEqual(1);
    expect(await db.travelTip.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await db.travelTip.findUnique({ where: { id: fresh.id } })).not.toBeNull();
  });
});
