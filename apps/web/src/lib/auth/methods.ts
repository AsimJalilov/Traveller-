import 'server-only';
import { getAuthMode, getSupabaseEnv } from './config';
import { devPasswordRequired } from './dev-session';

export interface AuthMethods {
  mode: 'supabase' | 'dev';
  email: boolean;
  phone: boolean;
  google: boolean;
  /** Test sign-in asks for the shared test password (hosted test sites). */
  testPassword?: boolean;
}

/** Ask Supabase which providers are enabled so we never show a button that cannot work. */
export async function getAuthMethods(): Promise<AuthMethods> {
  const mode = getAuthMode();
  if (mode === 'dev')
    return { mode, email: true, phone: false, google: false, testPassword: devPasswordRequired() };
  const env = getSupabaseEnv()!;
  try {
    const res = await fetch(`${env.url}/auth/v1/settings`, {
      headers: { apikey: env.key },
      next: { revalidate: 300 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const s = (await res.json()) as { external?: Record<string, boolean> };
    return {
      mode,
      email: !!s.external?.email,
      phone: !!s.external?.phone,
      google: !!s.external?.google,
    };
  } catch (error) {
    console.error('[auth] could not read Supabase settings, falling back to email only', error);
    return { mode, email: true, phone: false, google: false };
  }
}
