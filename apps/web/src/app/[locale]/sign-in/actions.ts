'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { REQUEST_LIMITS, safeNextPath } from '@travelapp/core';
import { getAuthMode } from '@/lib/auth/config';
import {
  DEV_SESSION_COOKIE,
  checkDevPassword,
  createDevSessionToken,
} from '@/lib/auth/dev-session';
import { clientIp, withinLimit } from '@/lib/rate-limit';

export async function devSignIn(
  _prev: { error?: string; email?: string } | null,
  form: FormData,
): Promise<{ error?: string; email?: string }> {
  if (getAuthMode() !== 'dev') return { error: 'genericError' };
  const email = z.email().safeParse(String(form.get('email') ?? '').trim());
  if (!email.success) return { error: 'invalidEmail' };
  if (!(await withinLimit(REQUEST_LIMITS.apiDevLogin, await clientIp())))
    return { error: 'tooManyAttempts', email: email.data };
  if (!checkDevPassword(form.get('password')))
    return { error: 'wrongTestPassword', email: email.data };

  (await cookies()).set(DEV_SESSION_COOKIE, createDevSessionToken(email.data), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });
  redirect(safeNextPath(String(form.get('next') ?? ''), '/'));
}
