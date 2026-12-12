/**
 * One-time backfill: encrypts Telegram chat ids and push subscriptions that were stored in plaintext
 * before field-level encryption, and fills their blind-index columns. Safe to run repeatedly.
 *   pnpm --filter @travelapp/db db:encrypt
 */
import { isEncrypted } from '@travelapp/core/crypto';
import { createPrismaClient } from '../src/client';
import { chatIdHash, endpointHash, fieldCipher } from '../src/crypto';

const db = createPrismaClient();

async function main() {
  const c = fieldCipher();
  let users = 0;
  let subs = 0;
  for (const u of await db.user.findMany({
    where: { telegramChatId: { not: null } },
    select: { id: true, telegramChatId: true, telegramChatIdHash: true },
  })) {
    const plain = c.decrypt(u.telegramChatId as string);
    if (isEncrypted(u.telegramChatId as string) && u.telegramChatIdHash) continue;
    await db.user.update({
      where: { id: u.id },
      data: { telegramChatId: c.encrypt(plain), telegramChatIdHash: chatIdHash(plain) },
    });
    users++;
  }
  for (const s of await db.pushSubscription.findMany()) {
    if (isEncrypted(s.endpoint) && isEncrypted(s.p256dh) && isEncrypted(s.auth) && s.endpointHash)
      continue;
    const endpoint = c.decrypt(s.endpoint);
    await db.pushSubscription.update({
      where: { id: s.id },
      data: {
        endpoint: c.encrypt(endpoint),
        endpointHash: endpointHash(endpoint),
        p256dh: c.encrypt(c.decrypt(s.p256dh)),
        auth: c.encrypt(c.decrypt(s.auth)),
      },
    });
    subs++;
  }
  console.log(`[encrypt] users: ${users}, push subscriptions: ${subs}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
