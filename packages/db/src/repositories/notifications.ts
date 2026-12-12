import { createHash, randomBytes } from 'node:crypto';
import type { PushTarget, TelegramLinkStore } from '@travelapp/core/notify';
import type { PrismaClient } from '../generated/prisma/client';
import {
  chatIdHash,
  decryptChatId,
  decryptPushTargets,
  endpointHash,
  fieldCipher,
} from '../crypto';

type Db = PrismaClient;

export const TELEGRAM_LINK_TTL_MINUTES = 15;

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** New one-time token for t.me/<bot>?start=<token>. Older unused tokens of the user are dropped. */
export async function createTelegramLinkToken(db: Db, userId: string, now = new Date()) {
  const token = randomBytes(24).toString('base64url'); // 32 chars, Telegram start-payload safe
  await db.$transaction([
    db.telegramLinkToken.deleteMany({ where: { userId, usedAt: null } }),
    db.telegramLinkToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TELEGRAM_LINK_TTL_MINUTES * 60_000),
      },
    }),
  ]);
  return token;
}

const NO_CHAT = { telegramChatId: null, telegramChatIdHash: null } as const;

export async function unlinkTelegram(db: Db, userId: string) {
  await db.user.update({ where: { id: userId }, data: NO_CHAT });
}

export class PrismaTelegramLinkStore implements TelegramLinkStore {
  constructor(private readonly db: Db) {}

  async consumeLinkToken(token: string, now: Date) {
    const tokenHash = hashToken(token);
    // Atomic: only one concurrent /start can use a token.
    const used = await this.db.telegramLinkToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (used.count !== 1) return null;
    const row = await this.db.telegramLinkToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, locale: true, deletedAt: true } } },
    });
    if (!row || row.user.deletedAt) return null;
    return { userId: row.user.id, locale: row.user.locale };
  }

  async linkChat(userId: string, chatId: string) {
    // A chat belongs to one account: move it if another account had it.
    const hash = chatIdHash(chatId);
    await this.db.$transaction([
      this.db.user.updateMany({
        where: { telegramChatIdHash: hash, NOT: { id: userId } },
        data: NO_CHAT,
      }),
      this.db.user.update({
        where: { id: userId },
        data: { telegramChatId: fieldCipher().encrypt(chatId), telegramChatIdHash: hash },
      }),
    ]);
  }

  async unlinkChat(chatId: string) {
    const user = await this.db.user.findUnique({
      where: { telegramChatIdHash: chatIdHash(chatId) },
      select: { id: true, locale: true },
    });
    if (!user) return null;
    await this.db.user.update({ where: { id: user.id }, data: NO_CHAT });
    return { locale: user.locale };
  }

  async localeForChat(chatId: string) {
    const user = await this.db.user.findUnique({
      where: { telegramChatIdHash: chatIdHash(chatId) },
      select: { locale: true },
    });
    return user?.locale ?? null;
  }
}

/** Saves (or moves to this user) a browser push subscription. */
export async function savePushSubscription(db: Db, userId: string, sub: PushTarget) {
  const c = fieldCipher();
  const keys = { p256dh: c.encrypt(sub.p256dh), auth: c.encrypt(sub.auth) };
  const hash = endpointHash(sub.endpoint);
  return db.pushSubscription.upsert({
    where: { endpointHash: hash },
    create: { userId, endpoint: c.encrypt(sub.endpoint), endpointHash: hash, ...keys },
    update: { userId, ...keys },
  });
}

export async function deletePushSubscription(db: Db, userId: string, endpoint: string) {
  const r = await db.pushSubscription.deleteMany({
    where: { userId, endpointHash: endpointHash(endpoint) },
  });
  return r.count;
}

/** Called when the push service says a subscription no longer exists (404/410). */
export async function deletePushEndpoint(db: Db, endpoint: string) {
  await db.pushSubscription.deleteMany({ where: { endpointHash: endpointHash(endpoint) } });
}

export async function notificationStatus(db: Db, userId: string) {
  const [user, pushCount] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { telegramChatId: true, email: true } }),
    db.pushSubscription.count({ where: { userId } }),
  ]);
  return { telegram: !!user?.telegramChatId, email: !!user?.email, pushCount };
}

export async function recipientFor(db: Db, userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { pushSubscriptions: true },
  });
  if (!user || user.deletedAt) return null;
  return {
    locale: user.locale,
    recipient: {
      email: user.email,
      telegramChatId: decryptChatId(user.telegramChatId),
      pushSubscriptions: decryptPushTargets(user.pushSubscriptions),
    },
  };
}
