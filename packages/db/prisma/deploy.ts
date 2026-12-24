/**
 * Hosted deploys (e.g. Vercel build step): seed the reference data only into an empty database,
 * so later deploys never overwrite what admins changed. Schema sync runs before this
 * (`prisma db push`, which refuses changes that would lose data).
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createPrismaClient } from '../src/client';

async function main() {
  const prisma = createPrismaClient();
  try {
    const countries = await prisma.country.count();
    if (countries > 0) {
      console.log(`[deploy] database already has ${countries} countries: seed skipped`);
      return;
    }
  } finally {
    await prisma.$disconnect();
  }
  console.log('[deploy] empty database: seeding reference data');
  execFileSync('npx', ['tsx', path.join(import.meta.dirname, 'seed.ts')], { stdio: 'inherit' });
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
