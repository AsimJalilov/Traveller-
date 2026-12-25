import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAdminEmail } from '@travelapp/core';
import { getPrisma, Prisma } from '@travelapp/db';
import { notFound } from 'next/navigation';
import { getAuthMode } from './config';
import { DEV_SESSION_COOKIE, verifyDevSessionToken } from './dev-session';
import { createSupabaseServerClient } from './supabase-server';
import { deletedAccountBlocks, jwtIssuedAt } from './tombstone';

export interface Identity {
  authId: string;
  email: string | null;
  phone: string | null;
  /** When this session was issued (ms), if known: older sessions cannot revive a deleted account. */
  issuedAt?: number;
}

/** Who is signed in according to the auth provider (verified server-side). */
export const getIdentity = cache(async (): Promise<Identity | null> => {
  if (getAuthMode() === 'dev') {
    const session = verifyDevSessionToken((await cookies()).get(DEV_SESSION_COOKIE)?.value);
    return session
      ? { authId: `dev:${session.email}`, email: session.email, phone: null, issuedAt: session.iat }
      : null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: s } = await supabase.auth.getSession();
  return {
    authId: data.user.id,
    email: data.user.email ?? null,
    phone: data.user.phone || null,
    issuedAt: jwtIssuedAt(s.session?.access_token),
  };
});

export const userInclude = { passports: { where: { isPrimary: true }, take: 1 } } as const;

export type AppUser = Prisma.UserGetPayload<{ include: typeof userInclude }>;

/** The signed-in user's app record, created on first visit. Emails in ADMIN_EMAILS are promoted to ADMIN. */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const identity = await getIdentity();
  return identity ? userForIdentity(identity) : null;
});

/** App record for a verified identity (cookie session or mobile bearer token). */
export async function userForIdentity(identity: Identity): Promise<AppUser | null> {
  const user = await loadOrCreateUser(identity);
  if (user && user.role === 'USER' && isAdminEmail(user.email)) {
    return getPrisma().user.update({
      where: { id: user.id },
      data: { role: 'ADMIN' },
      include: userInclude,
    });
  }
  return user;
}

export function isStaff(user: Pick<AppUser, 'role'> | null): boolean {
  return user?.role === 'ADMIN' || user?.role === 'EDITOR';
}

/** Admin pages: anyone who is not staff gets a 404 (the panel's existence is not advertised). */
export async function requireStaff(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) notFound();
  return user;
}

async function loadOrCreateUser(identity: Identity): Promise<AppUser | null> {
  const prisma = getPrisma();

  const existing = await prisma.user.findUnique({
    where: { authId: identity.authId },
    include: userInclude,
  });
  if (existing) return existing.deletedAt ? null : existing;
  if (await deletedAccountBlocks(identity)) return null;

  try {
    return await prisma.user.create({
      data: {
        authId: identity.authId,
        email: identity.email,
        phone: identity.phone,
        passports: { create: { countryCode: 'AZ', isPrimary: true } },
      },
      include: userInclude,
    });
  } catch (error) {
    // Same verified email/phone already belongs to a record from another auth id → link it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const match = await prisma.user.findFirst({
        where: {
          OR: [
            identity.email ? { email: identity.email } : {},
            identity.phone ? { phone: identity.phone } : {},
          ].filter((w) => Object.keys(w).length),
        },
      });
      if (match) {
        return prisma.user.update({
          where: { id: match.id },
          data: { authId: identity.authId },
          include: userInclude,
        });
      }
    }
    throw error;
  }
}

export async function requireUser(locale: string, nextPath = '/profile'): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${nextPath}`)}`);
  return user;
}

/** Passport used to personalize public pages: the user's, or Azerbaijan for visitors. */
export async function getViewerPassport(): Promise<string> {
  const user = await getCurrentUser().catch(() => null);
  return user?.passports[0]?.countryCode ?? 'AZ';
}
