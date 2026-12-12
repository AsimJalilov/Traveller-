import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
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
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
