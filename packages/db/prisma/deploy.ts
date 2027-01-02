/**
 * Hosted deploys (e.g. Vercel build step): seed the reference data only into an empty database,
 * so later deploys never overwrite what admins changed. The schema is synced first with
 * `prisma db push`, which refuses changes that would lose data. When it stops on such a warning
 * (e.g. a new unique index on an existing table), the diff is applied in one transaction only if
 * every statement that could lose data touches an empty table (see schema-sync.ts); otherwise
 * the deploy stops and nothing is changed. `--accept-data-loss` is never used.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPrismaClient } from '../src/client';
import { checkDiff, riskyTables, transactional } from './schema-sync';

const prisma = (args: string[], cwd: string, env: NodeJS.ProcessEnv, capture = false) =>
  execFileSync('npx', ['prisma', ...args], {
    cwd,
    env,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  });

async function syncSchema(dbDir: string, env: NodeJS.ProcessEnv) {
  try {
    prisma(['db', 'push'], dbDir, env);
    return;
  } catch {
    console.warn('[deploy] db push stopped: checking whether the change is safe to apply');
  }
  const script = prisma(
    [
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma/schema.prisma',
      '--script',
    ],
    dbDir,
    env,
    true,
  );
  const client = createPrismaClient(env.DATABASE_URL);
  try {
    const verdict = await checkDiff(script, async (table) => {
      const rows = await client.$queryRawUnsafe<{ any: boolean }[]>(
        `SELECT EXISTS (SELECT 1 FROM "${table.replace(/"/g, '')}") AS "any"`,
      );
      return rows[0]?.any ?? true;
    });
    if (!verdict.ok)
      throw new Error(
        `Schema change could lose data; not applied:\n- ${verdict.reasons.join('\n- ')}\n` +
          'Apply it by hand after a backup (see README, "Səfərlərim" → Deploy).',
      );
  } finally {
    await client.$disconnect();
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'travelapp-schema-'));
  try {
    const file = path.join(dir, 'sync.sql');
    writeFileSync(file, transactional(script, riskyTables(script)));
    prisma(['db', 'execute', '--file', file], dbDir, env);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // Confirms the database now matches the schema.
  prisma(['db', 'push'], dbDir, env);
}

async function main() {
  // Netlify DB sets NETLIFY_DATABASE_URL(_UNPOOLED); use them when DATABASE_URL is not set.
  // (process.env turns `undefined` into the string "undefined", so only assign real values.)
  const url = process.env.DATABASE_URL || process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL;
  if (url) process.env.DATABASE_URL = url;
  const unpooled = process.env.DATABASE_URL_UNPOOLED || process.env.NETLIFY_DATABASE_URL_UNPOOLED;
  if (unpooled) process.env.DATABASE_URL_UNPOOLED = unpooled;
  if (process.env.DB_DEPLOY_SKIP === '1') {
    // Netlify builds run outside Netlify's network can't reach Netlify Database; its schema and
    // seed come from apps/web/netlify/database/migrations instead (docs/deploy-netlify.md).
    console.warn('[deploy] schema sync skipped (DB_DEPLOY_SKIP=1)');
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not set. Connect a Postgres database (Vercel → Storage → Neon) or add the connection string in the hosting settings (see docs/deploy-vercel.md).',
    );
  }
  const dbDir = path.join(import.meta.dirname, '..');
  // Neon on Vercel gives a pooled DATABASE_URL and a direct DATABASE_URL_UNPOOLED: schema
  // changes go over the direct connection.
  const direct = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  await syncSchema(dbDir, { ...process.env, DATABASE_URL: direct });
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
