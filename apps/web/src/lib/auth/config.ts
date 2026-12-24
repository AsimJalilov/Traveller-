export type AuthMode = 'supabase' | 'dev';

export function getSupabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase's new name first, legacy name as fallback (literal refs so Next.js inlines them)
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

/**
 * AUTH_PROVIDER=dev enables a local-only email login (no emails sent) so the app runs without keys.
 * Default: supabase when its keys exist, otherwise dev. Dev auth is never allowed in production.
 */
export function getAuthMode(): AuthMode {
  const explicit = process.env.AUTH_PROVIDER;
  const mode: AuthMode =
    explicit === 'dev' || explicit === 'supabase'
      ? explicit
      : getSupabaseEnv()
        ? 'supabase'
        : 'dev';
  if (mode === 'dev' && process.env.NODE_ENV === 'production') {
    if (process.env.ALLOW_DEV_AUTH !== '1')
      throw new Error('Dev auth is disabled in production. Configure Supabase env vars.');
    // A hosted test site: sessions must not be signed with the public default secret, and
    // sign-in needs the shared test password.
    if ((process.env.DEV_AUTH_SECRET ?? '').length < 32 || !process.env.DEV_AUTH_PASSWORD)
      throw new Error(
        'Hosted test sign-in needs DEV_AUTH_SECRET (32+ characters) and DEV_AUTH_PASSWORD.',
      );
  }
  if (mode === 'supabase' && !getSupabaseEnv()) {
    throw new Error(
      'AUTH_PROVIDER=supabase but NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing',
    );
  }
  return mode;
}
