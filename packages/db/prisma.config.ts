import { config } from 'dotenv';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

// Single source of truth: the monorepo root .env
config({ path: path.resolve(import.meta.dirname, '../../.env'), quiet: true });

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'tsx --env-file-if-exists=../../.env prisma/seed.ts',
  },
  // `prisma generate` (postinstall) needs no database, so a missing URL must not stop an
  // install (e.g. on Vercel). Commands that connect fail with a clear message instead.
  datasource: { url: process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL || '' },
});
