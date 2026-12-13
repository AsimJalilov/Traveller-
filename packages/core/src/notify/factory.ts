import { ConsoleNotifier, ResendEmailNotifier, type Notifier } from './notify';
import { TelegramClient, TelegramNotifier } from './telegram';
import { ExpoPushNotifier } from './expo-push';
import { WebPushNotifier } from './web-push';

/** Real notifiers when configured; the console mock otherwise so dev works without keys. */
export function createNotifiers(
  env: Record<string, string | undefined> = process.env,
  hooks: { onPushGone?: (endpoint: string) => Promise<void> } = {},
): Notifier[] {
  const list: Notifier[] = [];
  if (env.TELEGRAM_BOT_TOKEN)
    list.push(new TelegramNotifier(new TelegramClient(env.TELEGRAM_BOT_TOKEN)));
  if (env.VAPID_PRIVATE_KEY && env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_SUBJECT)
    list.push(
      new WebPushNotifier(
        {
          subject: env.VAPID_SUBJECT,
          publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
          privateKey: env.VAPID_PRIVATE_KEY,
        },
        hooks.onPushGone,
      ),
    );
  // The mobile app's push needs no key (EXPO_ACCESS_TOKEN only if "enhanced security" is on).
  if (env.EXPO_PUSH !== 'off')
    list.push(new ExpoPushNotifier(env.EXPO_ACCESS_TOKEN, hooks.onPushGone));
  if (env.RESEND_API_KEY && env.EMAIL_FROM)
    list.push(new ResendEmailNotifier(env.RESEND_API_KEY, env.EMAIL_FROM));
  else list.push(new ConsoleNotifier());
  return list;
}
