import { NextResponse, type NextRequest } from 'next/server';
import { isLocale } from '@travelapp/i18n';
import { getAuthMode } from '@/lib/auth/config';
import { DEV_SESSION_COOKIE } from '@/lib/auth/dev-session';
import { createSupabaseServerClient } from '@/lib/auth/supabase-server';

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? '');
  const response = NextResponse.redirect(
    new URL(`/${isLocale(locale) ? locale : 'az'}`, request.url),
    303,
  );

  if (getAuthMode() === 'dev') {
    response.cookies.delete(DEV_SESSION_COOKIE);
  } else {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  return response;
}
