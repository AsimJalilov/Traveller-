import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@travelapp/core', '@travelapp/db', '@travelapp/i18n'],
  serverExternalPackages: ['@prisma/adapter-pg', 'pg', 'web-push'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  poweredByHeader: false,
  async headers() {
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      {
        key: 'Content-Security-Policy',
        // frame-src: only the free Google Maps Embed map (loaded after the user taps the map).
        value:
          "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; frame-src 'self' https://www.google.com",
      },
    ];
    if (process.env.NODE_ENV === 'production')
      security.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    if (process.env.SITE_NOINDEX === '1')
      security.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
    return [{ source: '/:path*', headers: security }];
  },
};

export default config;
