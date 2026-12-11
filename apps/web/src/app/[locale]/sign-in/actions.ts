'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { safeNextPath } from '@travelapp/core';
import { getAuthMode } from '@/lib/auth/config';
import { DEV_SESSION_COOKIE, createDevSessionToken } from '@/lib/auth/dev-session';

export async function devSignIn(_prev: { error?: string } | null, form: FormData) {
  if (getAuthMode() !== 'dev') return { error: 'genericError' };
  const email = z.email().safeParse(String(form.get('email') ?? '').trim());
  if (!email.success) return { error: 'invalidEmail' };

  (await cookies()).set(DEV_SESSION_COOKIE, createDevSessionToken(email.data), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
  redirect(safeNextPath(String(form.get('next') ?? ''), '/'));
}
