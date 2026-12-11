import { NextResponse, type NextRequest } from 'next/server';
import { LOCALES, negotiateLocale } from '@travelapp/i18n';

const LOCALE_COOKIE = 'locale';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasLocale = LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (hasLocale) return NextResponse.next();

  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale =
    LOCALES.find((l) => l === cookieLocale) ??
    negotiateLocale(request.headers.get('accept-language'));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    '/((?!_next|api|favicon.ico|icon.svg|manifest.webmanifest|robots.txt|sitemap.xml|.*\\..*).*)',
  ],
};
