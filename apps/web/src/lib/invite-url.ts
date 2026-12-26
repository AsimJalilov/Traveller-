import 'server-only';
import { headers } from 'next/headers';
import { siteUrl } from '@/lib/seo';

/** Hosts whose request origin may be used for links: this machine only. */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

/**
 * Base URL for invite links. A configured `NEXT_PUBLIC_SITE_URL` (production) is always used,
 * except on the `next dev` server. Without it, a local server (dev or `scripts/test-server.sh` on
 * any port) uses the request origin — but only for loopback hosts, so a spoofed Host header can
 * never put another site into a link. Everything else falls back to `siteUrl()`.
 */
export async function inviteBaseUrl(): Promise<string> {
  const configured = !!process.env.NEXT_PUBLIC_SITE_URL;
  const devServer = process.env.NODE_ENV === 'development';
  if (configured && !devServer) return siteUrl();
  if (!configured && process.env.VERCEL) return siteUrl();
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  if (!LOCAL_HOST.test(host)) return siteUrl();
  const proto = h.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}
