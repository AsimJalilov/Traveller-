import 'server-only';
import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@travelapp/i18n';
import { userFromBearer } from '@/lib/auth/bearer';
import type { AppUser } from '@/lib/auth/session';
import { clientIp, withinLimit } from '@/lib/rate-limit';

/** JSON API for the mobile app (`/api/v1`). Errors are `{ error: code }` with an HTTP status. */
export const apiError = (code: string, status: number) =>
  NextResponse.json({ error: code }, { status, headers: { 'Cache-Control': 'no-store' } });

export const apiJson = (data: unknown, init?: { status?: number }) =>
  NextResponse.json(data, { status: init?.status, headers: { 'Cache-Control': 'no-store' } });

export function apiLocale(req: Request, fallback?: string | null): Locale {
  const q = new URL(req.url).searchParams.get('locale');
  if (isLocale(q)) return q;
  return isLocale(fallback) ? fallback : DEFAULT_LOCALE;
}

/** Per-IP request budget for the whole API; returns a 429 response when spent. */
export async function apiThrottle() {
  return (await withinLimit(REQUEST_LIMITS.api, await clientIp()))
    ? null
    : apiError('rate_limited', 429);
}

/** The user when a valid bearer token is sent; null for guests (public endpoints). */
export async function apiOptionalUser(req: Request): Promise<AppUser | null> {
  if (!req.headers.get('authorization')) return null;
  try {
    return await userFromBearer(req);
  } catch {
    return null;
  }
}

export const passportOf = (user: AppUser | null, req: Request) => {
  const q = new URL(req.url).searchParams.get('passport')?.toUpperCase();
  return user?.passports[0]?.countryCode ?? (q && /^[A-Z]{2}$/.test(q) ? q : 'AZ');
};

export async function apiBody(req: Request): Promise<Record<string, unknown> | null> {
  const b = (await req.json().catch(() => null)) as unknown;
  return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
}

/** Signed-in user from the bearer token, or a 401 response. */
export async function apiUser(req: Request): Promise<AppUser | NextResponse> {
  const limited = await apiThrottle();
  if (limited) return limited;
  try {
    const user = await userFromBearer(req);
    return user ?? apiError('unauthorized', 401);
  } catch (e) {
    console.error('[api] auth failed', (e as Error).message);
    return apiError('unauthorized', 401);
  }
}

/**
 * Bearer token (app) or the web session cookie (same-site `<img>` previews and downloads on
 * the web page). Read-only GET routes only: writes from the web go through server actions.
 */
export async function apiUserOrSession(req: Request): Promise<AppUser | NextResponse> {
  if (req.headers.get('authorization')) return apiUser(req);
  const limited = await apiThrottle();
  if (limited) return limited;
  const { getCurrentUser } = await import('@/lib/auth/session');
  const user = await getCurrentUser().catch(() => null);
  return user ?? apiError('unauthorized', 401);
}
