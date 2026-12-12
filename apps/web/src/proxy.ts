import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { LOCALES, negotiateLocale } from '@travelapp/i18n';

const LOCALE_COOKIE = 'locale';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasLocale = LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));

  if (!hasLocale && !pathname.startsWith('/auth/') && pathname !== '/go') {
    const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
    const locale =
      LOCALES.find((l) => l === cookieLocale) ??
      negotiateLocale(request.headers.get('accept-language'));
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }

  const response = await refreshSupabaseSession(request);
  // Remember the language the user is browsing in, so "/" sends them back to it.
  const current = pathname.split('/')[1];
  if (hasLocale && current && request.cookies.get(LOCALE_COOKIE)?.value !== current) {
    response.cookies.set(LOCALE_COOKIE, current, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

/** Keeps the Supabase auth cookies fresh on every navigation (no-op without Supabase). */
async function refreshSupabaseSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase's new name first, legacy name as fallback (literal refs so Next.js inlines them)
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || process.env.AUTH_PROVIDER === 'dev') return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  try {
    await supabase.auth.getUser();
  } catch (error) {
    console.error('[proxy] session refresh failed', error);
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next|api|favicon.ico|icon.svg|manifest.webmanifest|robots.txt|sitemap.xml|.*\\..*).*)',
  ],
};
