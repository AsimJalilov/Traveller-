import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getAuthMode, getSupabaseEnv } from './config';
import { verifyDevSessionToken } from './dev-session';
import { userForIdentity, type AppUser, type Identity } from './session';
import { jwtIssuedAt } from './tombstone';

/**
 * Identity from an `Authorization: Bearer <token>` header (mobile app).
 * Supabase mode: a Supabase access token, verified with Supabase. Dev mode: a dev session token.
 */
export async function identityFromBearer(req: Request): Promise<Identity | null> {
  const header = req.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(\S+)$/i.exec(header);
  const token = m?.[1];
  if (!token) return null;
  if (getAuthMode() === 'dev') {
    const s = verifyDevSessionToken(token);
    return s ? { authId: `dev:${s.email}`, email: s.email, phone: null, issuedAt: s.iat } : null;
  }
  const env = getSupabaseEnv();
  if (!env) return null;
  const client = createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return {
    authId: data.user.id,
    email: data.user.email ?? null,
    phone: data.user.phone || null,
    issuedAt: jwtIssuedAt(token),
  };
}

export async function userFromBearer(req: Request): Promise<AppUser | null> {
  const identity = await identityFromBearer(req);
  return identity ? userForIdentity(identity) : null;
}
