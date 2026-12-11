import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@travelapp/core';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';

/** Supabase redirects here after a magic link / OAuth sign-in (PKCE code exchange). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNextPath(searchParams.get('next'), '/');

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
    console.error('[auth/callback] code exchange failed', error.message);
  }
  const locale = next.split('/')[1] || 'az';
  return NextResponse.redirect(new URL(`/${locale}/sign-in?error=callback`, origin));
}
