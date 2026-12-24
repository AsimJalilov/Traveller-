'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isDeleteConfirmed, parseProfileInput, type ProfileFieldError } from '@travelapp/core';
import { getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getAuthMode } from '@/lib/auth/config';
import { deleteUserEverywhere } from '@/lib/auth/delete-account';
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
  const { passportCountryCode, homeAirport, locale, currency, displayName } = parsed.data;

  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { homeAirport, locale, currency, displayName },
    }),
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

  if ((await deleteUserEverywhere(user)) === 'billing') return { billing: true };

  // Session.
  if (getAuthMode() === 'dev') (await cookies()).delete(DEV_SESSION_COOKIE);
  else await (await createSupabaseServerClient()).auth.signOut();
  redirect(`/${locale}`);
}
