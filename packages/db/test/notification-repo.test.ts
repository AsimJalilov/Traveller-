import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/notifications';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('notification repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  const mkUser = async (tag: string) => {
    const u = await db.user.create({
      data: { email: `notif-${tag}-${Date.now()}@example.test`, locale: 'tr' },
    });
    ids.push(u.id);
    return u.id;
  };
  let a = '';
  let b = '';
  beforeAll(async () => {
    a = await mkUser('a');
    b = await mkUser('b');
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it('stores only a hash and lets a token be used once', async () => {
    const now = new Date();
    const token = await repo.createTelegramLinkToken(db, a, now);
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await db.telegramLinkToken.count({ where: { tokenHash: token } })).toBe(0);
    const store = new repo.PrismaTelegramLinkStore(db);
    expect(await store.consumeLinkToken(token, now)).toEqual({ userId: a, locale: 'tr' });
    expect(await store.consumeLinkToken(token, now)).toBeNull();
  });

  it('rejects expired and replaced tokens', async () => {
    const now = new Date();
    const store = new repo.PrismaTelegramLinkStore(db);
    const old = await repo.createTelegramLinkToken(db, a, now);
    const fresh = await repo.createTelegramLinkToken(db, a, now);
    expect(await store.consumeLinkToken(old, now)).toBeNull();
    const late = new Date(now.getTime() + (repo.TELEGRAM_LINK_TTL_MINUTES + 1) * 60_000);
    expect(await store.consumeLinkToken(fresh, late)).toBeNull();
  });

  it('links a chat to one account only and unlinks it', async () => {
    const store = new repo.PrismaTelegramLinkStore(db);
    const chat = `9${Date.now()}`;
    await store.linkChat(a, chat);
    await store.linkChat(b, chat);
    expect((await db.user.findUnique({ where: { id: a } }))?.telegramChatId).toBeNull();
    expect(await store.localeForChat(chat)).toBe('tr');
    expect(await store.unlinkChat(chat)).toEqual({ locale: 'tr' });
    expect(await store.unlinkChat(chat)).toBeNull();
  });

  it('upserts, moves and deletes push subscriptions', async () => {
    const sub = { endpoint: `https://push.example.test/${Date.now()}`, p256dh: 'k', auth: 'a' };
    await repo.savePushSubscription(db, a, sub);
    await repo.savePushSubscription(db, b, { ...sub, auth: 'a2' });
    expect(await repo.notificationStatus(db, a)).toMatchObject({ pushCount: 0 });
    expect(await repo.notificationStatus(db, b)).toMatchObject({ pushCount: 1 });
    expect((await repo.recipientFor(db, b))?.recipient.pushSubscriptions).toEqual([
      { ...sub, auth: 'a2' },
    ]);
    expect(await repo.deletePushSubscription(db, a, sub.endpoint)).toBe(0); // not a's
    await repo.deletePushEndpoint(db, sub.endpoint);
    expect(await repo.notificationStatus(db, b)).toMatchObject({ pushCount: 0 });
  });

  it('stores chat ids and push subscriptions encrypted, never in plaintext', async () => {
    const store = new repo.PrismaTelegramLinkStore(db);
    const chat = `7${Date.now()}`;
    await store.linkChat(a, chat);
    const row = await db.user.findUnique({ where: { id: a } });
    expect(row?.telegramChatId).toMatch(/^v1\./);
    expect(row?.telegramChatId).not.toContain(chat);
    expect(row?.telegramChatIdHash).not.toContain(chat);
    expect((await repo.recipientFor(db, a))?.recipient.telegramChatId).toBe(chat);

    const sub = {
      endpoint: `https://push.example.test/enc-${Date.now()}`,
      p256dh: 'pkey',
      auth: 'akey',
    };
    await repo.savePushSubscription(db, a, sub);
    const raw = await db.pushSubscription.findFirst({ where: { userId: a } });
    for (const v of [raw?.endpoint, raw?.p256dh, raw?.auth]) expect(v).toMatch(/^v1\./);
    expect(JSON.stringify(raw)).not.toContain('push.example.test');
    expect((await repo.recipientFor(db, a))?.recipient.pushSubscriptions).toEqual([sub]);
    await store.unlinkChat(chat);
    await repo.deletePushSubscription(db, a, sub.endpoint);
  });
});
