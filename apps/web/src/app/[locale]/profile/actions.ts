'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { isDeleteConfirmed, parseProfileInput, type ProfileFieldError } from '@travelapp/core';
import { createPaymentProvider, type PaymentProviderName } from '@travelapp/core/billing';
import { billingRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getAuthMode, getSupabaseEnv } from '@/lib/auth/config';
import { DEV_SESSION_COOKIE } from '@/lib/auth/dev-session';
import { getCurrentUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';

export type ProfileState =
  { status: 'idle' } | { status: 'saved' } | { status: 'error'; fields: ProfileFieldError[] };

export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await getCurrentUser();
  if (!user) redirect('/');

  const parsed = parseProfileInput(Object.fromEntries(form));
  if (!parsed.ok) return { status: 'error', fields: parsed.fields };
  const { passportCountryCode, homeAirport, locale, displayName } = parsed.data;

  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { homeAirport, locale, displayName } }),
    // MVP: one passport per user. Only the country code is stored.
    prisma.passport.deleteMany({ where: { userId: user.id } }),
    prisma.passport.create({
      data: { userId: user.id, countryCode: passportCountryCode, isPrimary: true },
    }),
  ]);

  (await cookies()).set('locale', locale, {
    path: '/',
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60,
  });
  const current = String(form.get('currentLocale') ?? '');
  if (current !== locale) redirect(`/${locale}/profile?saved=1`);
  return { status: 'saved' };
}

export async function deleteAccount(
  _prev: { error?: boolean; billing?: boolean } | null,
  form: FormData,
) {
  if (!isDeleteConfirmed(form.get('confirm'))) return { error: true };
  const user = await getCurrentUser();
  const localeRaw = String(form.get('currentLocale') ?? '');
  const locale = isLocale(localeRaw) ? localeRaw : 'az';
  if (!user) redirect(`/${locale}`);

  // 0) A renewing Premium subscription is stopped first, so a deleted account is never charged.
  const sub = await billingRepo.renewingSubscription(getPrisma(), user.id);
  if (sub) {
    try {
      await createPaymentProvider(sub.provider as PaymentProviderName).cancelNow(sub.externalId);
      await billingRepo.markExpired(getPrisma(), user.id);
    } catch (e) {
      console.error('[deleteAccount] could not cancel subscription', (e as Error).message);
      return { billing: true };
    }
  }

  // 1) Our data: cascades to passports, searches, alerts, snapshots, reminders, trips.
  await getPrisma().user.delete({ where: { id: user.id } });

  // 2) Auth provider record + session.
  const store = await cookies();
  if (getAuthMode() === 'dev') {
    store.delete(DEV_SESSION_COOKIE);
  } else {
    const env = getSupabaseEnv()!;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceKey && user.authId) {
      const admin = createClient(env.url, serviceKey, { auth: { persistSession: false } });
      const { error } = await admin.auth.admin.deleteUser(user.authId);
      if (error) console.error('[deleteAccount] Supabase auth user deletion failed', error.message);
    } else {
      console.warn(
        '[deleteAccount] SUPABASE_SERVICE_ROLE_KEY missing — app data deleted, auth record kept',
      );
    }
    await (await createSupabaseServerClient()).auth.signOut();
  }
  redirect(`/${locale}`);
}
