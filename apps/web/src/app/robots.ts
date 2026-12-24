import type { MetadataRoute } from 'next';
import { noIndex, siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  if (noIndex()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/auth/',
        '/go',
        '/*/profile',
        '/*/sign-in',
        '/*/admin',
        '/*/alerts',
        '/*/reminders',
        '/*/offline',
        '/*/compensation/claim',
        '/*/compensation/claims',
        '/api/',
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
