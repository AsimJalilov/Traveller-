/**
 * Safe schema sync for hosted deploys when `prisma db push` stops on a data-loss warning
 * (e.g. a new unique index on an existing table). Never uses --accept-data-loss: the diff script
 * is applied only when every statement that could lose data touches an empty table, and the whole
 * script runs in one transaction, so a failing statement (duplicates for a unique index, a NOT
 * NULL column on rows) changes nothing.
 */

export interface RiskyStatement {
  statement: string;
  /** Table the statement changes, or null when it cannot be told (always refused). */
  table: string | null;
}

// Statements that can remove or rewrite stored data. Adding tables, columns, indexes and foreign
// keys is not listed: if it cannot be done on the existing rows, Postgres refuses it.
// A column type change is caught in both forms (`SET DATA TYPE x` and `TYPE "Enum" USING …`).
const RISKY =
  /\bDROP\s+(TABLE|COLUMN|SCHEMA|TYPE|VIEW)\b|\bALTER\s+COLUMN\s+"?[\w$]+"?\s+(SET\s+DATA\s+)?TYPE\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+"|\bALTER\s+TYPE\b(?![^;]*\bADD\s+VALUE\b)|\bRENAME\b/i;
const TABLE = /^\s*(?:ALTER|DROP)\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:"public"\.)?"(\w+)"/i;

/** SQL statements of a `prisma migrate diff --script` output, without comments. */
export function splitStatements(script: string): string[] {
  return script
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Statements that could lose data, with the table each one changes. */
export function riskyStatements(script: string): RiskyStatement[] {
  return splitStatements(script)
    .filter((s) => RISKY.test(s))
    .map((statement) => ({ statement, table: TABLE.exec(statement)?.[1] ?? null }));
}

/** Tables changed by risky statements (each must be empty for the diff to be applied). */
export function riskyTables(script: string): string[] {
  return [...new Set(riskyStatements(script).flatMap((r) => (r.table ? [r.table] : [])))];
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;
const quoteLiteral = (text: string) => `'${text.replace(/'/g, "''")}'`;

/**
 * The script wrapped in one transaction. Each table in `emptyTables` is locked and checked
 * again inside the transaction, so rows written after `checkDiff` (a request during the deploy)
 * abort the whole change instead of being lost.
 */
export function transactional(script: string, emptyTables: readonly string[] = []): string {
  const guards = emptyTables.flatMap((t) => [
    `LOCK TABLE ${quoteIdent(t)} IN ACCESS EXCLUSIVE MODE;`,
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM ${quoteIdent(t)}) THEN RAISE EXCEPTION ${quoteLiteral(
      `${t} has rows: schema change not applied`,
    ).replace(/\$/g, '')}; END IF; END $$;`,
  ]);
  return `BEGIN;\n${[...guards, ...splitStatements(script).map((s) => `${s};`)].join(
    '\n',
  )}\nCOMMIT;\n`;
}

/**
 * Decides whether the diff may be applied: refused when a risky statement has no known table or
 * its table holds rows. `hasRows` answers for one table name.
 */
export async function checkDiff(
  script: string,
  hasRows: (table: string) => Promise<boolean>,
): Promise<{ ok: true } | { ok: false; reasons: string[] }> {
  const reasons: string[] = [];
  for (const r of riskyStatements(script)) {
    if (!r.table) reasons.push(`cannot tell which table this changes: ${r.statement}`);
    else if (await hasRows(r.table)) reasons.push(`"${r.table}" has rows: ${r.statement}`);
  }
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
