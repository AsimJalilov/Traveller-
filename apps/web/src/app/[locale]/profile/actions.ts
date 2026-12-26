'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  isDeleteConfirmed,
  parsePassportExpiry,
  parseProfileInput,
  type ProfileFieldError,
} from '@travelapp/core';
import { getPrisma, passportRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getAuthMode } from '@/lib/auth/config';
import { deleteUserEverywhere } from '@/lib/auth/delete-account';
import { DEV_SESSION_COOKIE } from '@/lib/auth/dev-session';
import { getCurrentUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';

export type ProfileState =
  | { status: 'idle' }
  | { status: 'saved'; hasExpiry?: boolean }
  | { status: 'error'; fields: ProfileFieldError[] };

export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await getCurrentUser();
  if (!user) redirect('/');

  const parsed = parseProfileInput(Object.fromEntries(form));
  // Passport expiry: the only passport detail besides the country (encrypted, optional).
  const expiry = parsePassportExpiry(form.get('passportExpiresOn') ?? '');
  if (!parsed.ok || !expiry.ok)
    return {
      status: 'error',
      fields: [
        ...(parsed.ok ? [] : parsed.fields),
        ...(expiry.ok ? [] : ['passportExpiresOn' as const]),
      ],
    };
  const { passportCountryCode, homeAirport, locale, currency, displayName } = parsed.data;
  // The reminder switch is only rendered while a date is set.
  const remindExpiry = form.has('remindShown')
    ? form.get('remindPassportExpiry') === 'on'
    : undefined;

  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { homeAirport, locale, currency, displayName },
    });
    // Updated in place (never delete + recreate), so the expiry survives ordinary saves.
    await passportRepo.savePrimaryPassport(tx, user.id, {
      countryCode: passportCountryCode,
      expiresOn: expiry.value,
      remindExpiry,
    });
  });

  (await cookies()).set('locale', locale, {
    path: '/',
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60,
  });
  const current = String(form.get('currentLocale') ?? '');
  if (current !== locale) redirect(`/${locale}/profile?saved=1`);
  const saved = await passportRepo.getPrimaryPassport(prisma, user.id);
  return { status: 'saved', hasExpiry: !!saved?.expiresOn };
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
