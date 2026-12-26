import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConsoleNotifier,
  MAX_ACTIVE_ALERTS,
  adviceForAlert,
  checkAlert,
  type AdviceSnapshot,
  type FlightProvider,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/alerts';
import { exportUserData } from '../src/repositories/export';

// Integration test against the real database. Creates its own user and deletes it (cascade).
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('alert repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let userId = '';
  let otherId = '';
  const input = {
    origin: 'GYD',
    destination: 'TBS',
    countryCode: 'GE',
    departFrom: '2027-02-01',
    departTo: '2027-02-10',
    nights: 5,
    maxPrice: 100,
    dropPercent: 10,
    notifyRise: true,
    channels: ['email' as const],
  };

  beforeAll(async () => {
    const u = await db.user.create({ data: { email: `alerts-test-${Date.now()}@example.test` } });
    const o = await db.user.create({ data: { email: `alerts-other-${Date.now()}@example.test` } });
    userId = u.id;
    otherId = o.id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
    await db.$disconnect();
  });

  it('creates, lists and scopes alerts to their owner', async () => {
    const a = await repo.createAlert(db, userId, input);
    expect(a).toMatchObject({
      maxPriceCents: 10_000,
      nights: 5,
      channels: ['email'],
      active: true,
      notifyRise: true,
    });
    // Rises need a threshold: without one the flag is not stored.
    const plain = await repo.createAlert(db, userId, { ...input, dropPercent: null });
    expect(plain.notifyRise).toBe(false);
    expect(
      repo.toAlertRecord(a, { email: null, telegramChatId: null, deletedAt: null }),
    ).toMatchObject({
      dropPercent: 10,
      notifyRise: true,
    });
    await repo.deleteAlert(db, userId, plain.id);
    expect((await repo.listAlerts(db, userId)).map((x) => x.id)).toContain(a.id);
    expect(await repo.getAlert(db, otherId, a.id)).toBeNull();
    expect(await repo.deleteAlert(db, otherId, a.id)).toBe(false);
    expect(await repo.setAlertActive(db, otherId, a.id, false)).toBe(false);
  });

  it('records checks, lowest price, notifications and history order', async () => {
    const a = await repo.createAlert(db, userId, { ...input, maxPrice: 80 });
    const prices = [12_000, 9_000, null, 7_500];
    const store = new repo.PrismaAlertStore(db);
    const notifier = new ConsoleNotifier(() => undefined);
    let i = 0;
    const flights: FlightProvider = {
      name: 'seq',
      cheapestByDay: async () => [],
      cheapestRoundTrip: async (q) => {
        const p = prices[i++];
        return p == null
          ? null
          : {
              provider: 'seq',
              origin: q.origin,
              destination: q.destination,
              departDate: q.departDate,
              returnDate: q.returnDate,
              pricePerPersonCents: p,
              currency: 'USD',
              airline: null,
              transfers: 0,
              bookingUrl: 'https://example.com',
            };
      },
    };
    const owner = await db.user.findUniqueOrThrow({ where: { id: userId } });
    for (let n = 0; n < prices.length; n++) {
      const fresh = await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } });
      await checkAlert(repo.toAlertRecord(fresh, owner), {
        flights,
        store,
        notifiers: [notifier],
        buildMessage: () => ({ subject: 's', text: 't', url: 'https://x', linkLabel: 'l' }),
        now: new Date(Date.UTC(2027, 0, 10 + n)),
      });
    }
    const after = await repo.getAlert(db, userId, a.id);
    expect(after?.snapshots.map((s) => s.priceCents)).toEqual([12_000, 9_000, null, 7_500]);
    expect(after).toMatchObject({
      lastPriceCents: 7_500,
      lowestPriceCents: 7_500,
      lastNotifiedPriceCents: 7_500,
    });
    // 9000 was a 25% drop vs baseline 12000 (dropPercent 10) → notified; 7500 hit the $80 target → notified.
    expect(notifier.sent).toHaveLength(2);
    expect(await store.baselinePrice(a.id)).toBe(12_000);
  });

  it('finds due alerts and skips recently checked or paused ones', async () => {
    const now = new Date('2027-01-20T00:00:00Z');
    const due = await repo.createAlert(db, userId, input);
    const recent = await repo.createAlert(db, userId, input);
    const paused = await repo.createAlert(db, userId, input);
    await db.priceAlert.update({
      where: { id: recent.id },
      data: { lastCheckedAt: new Date('2027-01-19T23:00:00Z') },
    });
    await repo.setAlertActive(db, userId, paused.id, false);
    const ids = (await repo.dueAlerts(db, 6, now, 1000)).map((x) => x.id);
    expect(ids).toContain(due.id);
    expect(ids).not.toContain(recent.id);
    expect(ids).not.toContain(paused.id);
  });

  it('"when to buy": switch off by default, owner only, same window on list, detail and worker', async () => {
    const a = await repo.createAlert(db, userId, input);
    expect(a.notifyBuyAdvice).toBe(false);
    expect(await repo.setNotifyBuyAdvice(db, otherId, a.id, true)).toBe(false);
    expect(await repo.setNotifyBuyAdvice(db, userId, a.id, true)).toBe(true);

    const now = new Date();
    // 40 checks every 12 h (20 days) + one 40 days old: the window keeps the newest 30.
    await db.priceSnapshot.createMany({
      data: [
        ...Array.from({ length: 40 }, (_, i) => ({
          alertId: a.id,
          priceCents: i === 0 ? 8_000 : 10_000 + (i % 3) * 100,
          currency: 'USD',
          provider: 'mock',
          departDate: new Date('2027-02-03'),
          capturedAt: new Date(now.getTime() - i * 12 * 3_600_000),
        })),
        {
          alertId: a.id,
          priceCents: 1,
          currency: 'USD',
          provider: 'mock',
          capturedAt: new Date(now.getTime() - 40 * 86_400_000),
        },
      ],
    });
    const fromWorker = await repo.adviceChecks(db, a.id, now);
    expect(fromWorker).toHaveLength(30);
    const list = (await repo.listAlerts(db, userId)).find((x) => x.id === a.id);
    const detail = await repo.getAlert(db, userId, a.id);
    const advise = (snapshots: readonly AdviceSnapshot[]) =>
      adviceForAlert({
        snapshots,
        currency: 'USD',
        departFrom: '2027-02-01',
        departTo: '2027-02-10',
        now,
        today: now.toISOString().slice(0, 10),
        routeLateRise: null,
      });
    const w = advise(fromWorker);
    expect(w?.state).toBe('buy');
    expect(w?.points).toBe(30);
    expect(advise(list?.snapshots ?? [])).toEqual(w);
    expect(advise(detail?.snapshots ?? [])).toEqual(w);

    await repo.recordBuyAdvice(db, a.id, 'buy', now);
    expect(await db.priceAlert.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({
      buyAdviceState: 'buy',
      buyAdviceNotifiedAt: now,
    });
    const exported = await exportUserData(db, userId);
    expect(exported?.priceAlerts.find((x) => x.id === a.id)).toMatchObject({
      notifyBuyAdvice: true,
      buyAdviceState: 'buy',
      buyAdviceNotifiedAt: now,
    });
    // Route prices only (no alert or user data); the route rule needs much more data.
    const route = await repo.routeSnapshots(
      db,
      'GYD',
      'TBS',
      new Date(now.getTime() - 86_400_000 * 365),
      'USD',
    );
    expect(route.length).toBeGreaterThan(0);
    expect(Object.keys(route[0] ?? {}).sort()).toEqual(['capturedAt', 'departDate', 'priceCents']);
    expect(
      await repo.loadRouteLateRise(
        db,
        undefined,
        { origin: 'GYD', destination: 'TBS', currency: 'USD' },
        now,
      ),
    ).toBeNull();
  });

  it('limits active alerts per user', async () => {
    await db.priceAlert.deleteMany({ where: { userId } });
    for (let n = 0; n < MAX_ACTIVE_ALERTS; n++) await repo.createAlert(db, userId, input);
    await expect(repo.createAlert(db, userId, input)).rejects.toBeInstanceOf(repo.AlertLimitError);
  });

  it('cascades alerts and snapshots when the user is deleted', async () => {
    const u = await db.user.create({ data: { email: `alerts-del-${Date.now()}@example.test` } });
    const a = await repo.createAlert(db, u.id, input);
    await new repo.PrismaAlertStore(db).recordCheck(a.id, null, 'mock', new Date());
    await db.user.delete({ where: { id: u.id } });
    expect(await db.priceSnapshot.count({ where: { alertId: a.id } })).toBe(0);
  });
});
