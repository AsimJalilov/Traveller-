import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@travelapp/core', '@travelapp/db', '@travelapp/i18n'],
  serverExternalPackages: ['@prisma/adapter-pg', 'pg', 'web-push'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  poweredByHeader: false,
};

export default config;
