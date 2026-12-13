'use server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { withinLimit } from '@/lib/rate-limit';
import { redirect } from 'next/navigation';
import { dispatchNotification, isValidPushEndpoint } from '@travelapp/core/notify';
import { getPrisma, notificationRepo } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { getNotifiers, telegramBotUsername } from '@/lib/notify';
import { siteUrl } from '@/lib/seo';

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

async function userOrRedirect(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/profile`)}`);
  return user;
}

/** Creates a one-time link token and sends the user to the bot. */
export async function connectTelegram(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const bot = telegramBotUsername();
  if (!bot) redirect(`/${locale}/profile#notifications`);
  if (!(await withinLimit(REQUEST_LIMITS.telegramLink, user.id)))
    redirect(`/${locale}/profile?n=rate-limited#notifications`);
  const token = await notificationRepo.createTelegramLinkToken(getPrisma(), user.id);
  redirect(`https://t.me/${bot}?start=${token}`);
}

export async function disconnectTelegram(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  await notificationRepo.unlinkTelegram(getPrisma(), user.id);
  redirect(`/${locale}/profile?n=telegramOff#notifications`);
}

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  if (!(await withinLimit(REQUEST_LIMITS.pushSubscribe, user.id))) return { ok: false };
  const clean = {
    endpoint: String(input.endpoint ?? ''),
    p256dh: String(input.p256dh ?? ''),
    auth: String(input.auth ?? ''),
  };
  if (
    !isValidPushEndpoint(clean.endpoint) ||
    !/^[A-Za-z0-9_-]{20,200}$/.test(clean.p256dh) ||
    !/^[A-Za-z0-9_-]{8,100}$/.test(clean.auth)
  )
    return { ok: false };
  await notificationRepo.savePushSubscription(getPrisma(), user.id, clean);
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  await notificationRepo.deletePushSubscription(getPrisma(), user.id, String(endpoint ?? ''));
  return { ok: true };
}

/** Sends a test through the same channel order as real alerts. */
export async function sendTestNotification(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  if (!(await withinLimit(REQUEST_LIMITS.testNotification, user.id)))
    redirect(`/${locale}/profile?n=rate-limited#notifications`);
  const r = await notificationRepo.recipientFor(getPrisma(), user.id);
  const t = getMessages(locale).notifications.test;
  const result = r
    ? await dispatchNotification(
        ['telegram', 'push', 'email'],
        r.recipient,
        {
          subject: t.subject,
          text: t.text,
          url: `${siteUrl()}/${locale}/alerts`,
          linkLabel: t.link,
        },
        getNotifiers(),
      )
    : null;
  if (result && result.errors.length)
    console.error('[notify] test errors:', result.errors.join('; '));
  redirect(
    `/${locale}/profile?n=${result?.sent ? `test-${result.channel}` : 'test-failed'}#notifications`,
  );
}
