import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

/**
 * Connection string: `DATABASE_URL`, or the one Netlify Database sets (`NETLIFY_DB_URL`, older `NETLIFY_DATABASE_URL`) when
 * the site runs on Netlify.
 */
export const databaseUrl = (env: NodeJS.ProcessEnv = process.env) =>
  env.DATABASE_URL || env.NETLIFY_DB_URL || env.NETLIFY_DATABASE_URL || undefined;

export function createPrismaClient(connectionString = databaseUrl()) {
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForPrisma = globalThis as unknown as {
  __prisma?: ReturnType<typeof createPrismaClient>;
};

/** Lazily-created singleton (safe with Next.js hot reload). */
export function getPrisma() {
  globalForPrisma.__prisma ??= createPrismaClient();
  return globalForPrisma.__prisma;
}
