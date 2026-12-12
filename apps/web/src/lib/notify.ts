import 'server-only';
import { createNotifiers } from '@travelapp/core/notify';
import { getPrisma, notificationRepo } from '@travelapp/db';

export function getNotifiers() {
  return createNotifiers(process.env, {
    onPushGone: (endpoint) => notificationRepo.deletePushEndpoint(getPrisma(), endpoint),
  });
}

/** Bot username without "@", only if the bot is configured. */
export function telegramBotUsername(): string | null {
  const name = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, '').trim();
  return process.env.TELEGRAM_BOT_TOKEN && name && /^\w{5,32}$/.test(name) ? name : null;
}

export function pushPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT
    ? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    : null;
}

export function emailIsMock(): boolean {
  return !(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Channels this user has actually connected, in a form actions can filter with. */
export async function reachableChannels(userId: string) {
  const s = await notificationRepo.notificationStatus(getPrisma(), userId);
  return { telegram: s.telegram, push: s.pushCount > 0, email: s.email };
}
