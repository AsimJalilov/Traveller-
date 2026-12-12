import { createFieldCipher, type FieldCipher } from '@travelapp/core/crypto';

let cipher: FieldCipher | null = null;

/** Process-wide cipher for encrypted columns (Telegram chat id, push subscriptions). */
export function fieldCipher(): FieldCipher {
  return (cipher ??= createFieldCipher());
}

/** For tests: use a specific cipher. */
export function setFieldCipher(c: FieldCipher | null) {
  cipher = c;
}

export function chatIdHash(chatId: string) {
  return fieldCipher().blindIndex(`tg:${chatId}`);
}

export function endpointHash(endpoint: string) {
  return fieldCipher().blindIndex(`push:${endpoint}`);
}

export function decryptChatId(stored: string | null): string | null {
  return fieldCipher().decryptNullable(stored);
}

export function decryptPushTargets(
  subs: { endpoint: string; p256dh: string; auth: string }[],
): { endpoint: string; p256dh: string; auth: string }[] {
  const c = fieldCipher();
  return subs.map((s) => ({
    endpoint: c.decrypt(s.endpoint),
    p256dh: c.decrypt(s.p256dh),
    auth: c.decrypt(s.auth),
  }));
}
