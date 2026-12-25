import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  checkDiff,
  riskyStatements,
  riskyTables,
  splitStatements,
  transactional,
} from '../prisma/schema-sync';
import { createPrismaClient } from '../src/client';

const script = `-- AlterTable
ALTER TABLE "PriceAlert" ADD COLUMN     "tripId" TEXT;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "travelers" INTEGER NOT NULL DEFAULT 1,
ALTER COLUMN "startDate" SET DATA TYPE DATE;

-- CreateIndex
CREATE UNIQUE INDEX "PriceAlert_tripId_key" ON "PriceAlert"("tripId");

-- AddForeignKey
ALTER TABLE "PriceAlert" ADD CONSTRAINT "PriceAlert_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
`;

describe('safe schema sync (db:deploy)', () => {
  it('finds only the statements that could lose data', () => {
    expect(splitStatements(script)).toHaveLength(4);
    expect(riskyStatements(script).map((r) => r.table)).toEqual(['Trip']);
    expect(riskyStatements('DROP TABLE "Old";\nALTER TABLE "A" DROP COLUMN "b";')).toEqual([
      { statement: 'DROP TABLE "Old"', table: 'Old' },
      { statement: 'ALTER TABLE "A" DROP COLUMN "b"', table: 'A' },
    ]);
    expect(riskyStatements('ALTER TYPE "Role" ADD VALUE \'X\';')).toEqual([]);
    expect(riskyStatements('DROP TYPE "Role";')[0]?.table).toBeNull();
    // Both forms of a column type change, including an enum cast.
    expect(
      riskyTables(
        'ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role" USING ("role"::text::"Role");\n' +
          'ALTER TABLE "Trip" ALTER COLUMN "style" TYPE VARCHAR(5);',
      ),
    ).toEqual(['User', 'Trip']);
    expect(riskyStatements('ALTER TABLE "public"."Old" RENAME TO "New";')[0]?.table).toBe('Old');
    expect(riskyStatements('TRUNCATE "A";')[0]?.table).toBeNull();
  });

  it('applies only when every risky table is empty', async () => {
    expect(await checkDiff(script, async () => false)).toEqual({ ok: true });
    const refused = await checkDiff(script, async (t) => t === 'Trip');
    expect(refused.ok).toBe(false);
    expect(await checkDiff('DROP TYPE "Role";', async () => false)).toMatchObject({ ok: false });
  });

  it('wraps the script in one transaction', () => {
    const sql = transactional(script);
    expect(sql.startsWith('BEGIN;\n')).toBe(true);
    expect(sql.trimEnd().endsWith('COMMIT;')).toBe(true);
    expect(sql).not.toContain('--');
  });

  it('locks and re-checks each risky table inside the transaction', () => {
    const sql = transactional(script, riskyTables(script));
    const lines = sql.split('\n');
    expect(lines[1]).toBe('LOCK TABLE "Trip" IN ACCESS EXCLUSIVE MODE;');
    expect(lines[2]).toMatch(
      /^DO \$\$ BEGIN IF EXISTS \(SELECT 1 FROM "Trip"\) THEN RAISE EXCEPTION/,
    );
    expect(lines.findIndex((l) => l.startsWith('ALTER TABLE "Trip"'))).toBeGreaterThan(2);
  });
});

// Integration: the same `prisma db execute` call as db:deploy, on throwaway tables.
const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('safe schema sync on Postgres (integration)', { timeout: 60_000 }, () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = `SyncTest${Date.now()}`;
  const full = `${tag}Full`;
  const empty = `${tag}Empty`;
  const dir = mkdtempSync(path.join(tmpdir(), 'schema-sync-test-'));
  const execute = (sql: string) => {
    const file = path.join(dir, 'sync.sql');
    writeFileSync(file, sql);
    execFileSync('npx', ['prisma', 'db', 'execute', '--file', file], {
      cwd: path.join(import.meta.dirname, '..'),
      stdio: 'pipe',
    });
  };
  const columns = async (table: string) =>
    (
      await db.$queryRawUnsafe<{ column_name: string; data_type: string }[]>(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = $1 ORDER BY column_name`,
        table,
      )
    ).map((c) => `${c.column_name}:${c.data_type}`);

  afterAll(async () => {
    for (const t of [full, empty]) await db.$executeRawUnsafe(`DROP TABLE IF EXISTS "${t}"`);
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  });

  it('applies a risky change to an empty table and refuses it on a table with rows', async () => {
    await db.$executeRawUnsafe(`CREATE TABLE "${full}" ("id" TEXT PRIMARY KEY, "note" TEXT)`);
    await db.$executeRawUnsafe(`INSERT INTO "${full}" VALUES ('a', 'keep me')`);
    await db.$executeRawUnsafe(`CREATE TABLE "${empty}" ("id" TEXT PRIMARY KEY, "n" TEXT)`);

    const onEmpty = `ALTER TABLE "${empty}" ADD COLUMN "x" INTEGER;\nALTER TABLE "${empty}" ALTER COLUMN "n" SET DATA TYPE INTEGER USING "n"::integer;\n`;
    execute(transactional(onEmpty, riskyTables(onEmpty)));
    expect(await columns(empty)).toEqual(['id:text', 'n:integer', 'x:integer']);

    // Passed checkDiff earlier (say the row arrived during the deploy): the guard inside the
    // transaction stops it, and the column added before the risky statement is rolled back.
    const onFull = `ALTER TABLE "${full}" ADD COLUMN "y" INTEGER;\nALTER TABLE "${full}" DROP COLUMN "note";\n`;
    expect(riskyTables(onFull)).toEqual([full]);
    expect(() => execute(transactional(onFull, riskyTables(onFull)))).toThrow();
    expect(await columns(full)).toEqual(['id:text', 'note:text']);
    expect(await db.$queryRawUnsafe<{ note: string }[]>(`SELECT "note" FROM "${full}"`)).toEqual([
      { note: 'keep me' },
    ]);
  });

  it('rolls back every statement when a later one fails', async () => {
    const failing = `ALTER TABLE "${full}" ADD COLUMN "z" INTEGER;\nALTER TABLE "${full}" ADD COLUMN "w" INTEGER NOT NULL;\n`;
    expect(riskyTables(failing)).toEqual([]);
    expect(() => execute(transactional(failing))).toThrow();
    expect(await columns(full)).toEqual(['id:text', 'note:text']);
  });
});
