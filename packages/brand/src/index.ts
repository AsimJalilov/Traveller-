import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The only accessor of the platform logo (spec docs/specs/2026-12-31-travel-map.md, "Logo — one
 * source"). The artwork is `packages/brand/logo.svg`, or `logo.png` when the owner sends a PNG;
 * exactly one of them must exist. Files are read on every call, so a replaced file is used by
 * the next card without any other change.
 */
export const LOGO_FILES = ['logo.svg', 'logo.png'] as const;
export type LogoFileName = (typeof LOGO_FILES)[number];

export interface LogoFile {
  name: LogoFileName;
  path: string;
  contentType: 'image/svg+xml' | 'image/png';
}

const PACKAGE_NAME = '@travelapp/brand';

const isBrandDir = (dir: string) => {
  const pkg = path.join(dir, 'package.json');
  if (!existsSync(pkg)) return false;
  try {
    return (JSON.parse(readFileSync(pkg, 'utf8')) as { name?: string }).name === PACKAGE_NAME;
  } catch {
    return false;
  }
};

/**
 * Directory of this package, found from the working directory upwards (`packages/brand` of the
 * monorepo). Works the same for the Next.js server (cwd `apps/web`), tests and scripts, without
 * relying on bundler-specific `import.meta.url` handling. `BRAND_DIR` overrides it (tests).
 */
export function brandDir(start = process.cwd(), env = process.env): string {
  if (env.BRAND_DIR) return env.BRAND_DIR;
  let dir = path.resolve(start);
  for (;;) {
    if (isBrandDir(dir)) return dir;
    const candidate = path.join(dir, 'packages', 'brand');
    if (isBrandDir(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error(`${PACKAGE_NAME} not found from ${start}`);
    dir = parent;
  }
}

/** The logo file in use: `logo.svg` if present, else `logo.png`; throws when neither or both. */
export function logoFile(dir = brandDir()): LogoFile {
  const present = LOGO_FILES.filter((f) => existsSync(path.join(dir, f)));
  if (present.length !== 1)
    throw new Error(
      `Exactly one of ${LOGO_FILES.join(', ')} must exist in ${dir} (found ${present.length})`,
    );
  const name = present[0] as LogoFileName;
  return {
    name,
    path: path.join(dir, name),
    contentType: name === 'logo.svg' ? 'image/svg+xml' : 'image/png',
  };
}

export function logoBytes(dir = brandDir()): Buffer {
  return readFileSync(logoFile(dir).path);
}

/** The SVG markup, or null when the logo is a PNG. */
export function logoSvg(dir = brandDir()): string | null {
  const f = logoFile(dir);
  return f.contentType === 'image/svg+xml' ? readFileSync(f.path, 'utf8') : null;
}

/** `data:` URI of the logo, for `<img src>` inside generated images (`ImageResponse`). */
export function logoDataUri(dir = brandDir()): string {
  const f = logoFile(dir);
  return `data:${f.contentType};base64,${readFileSync(f.path).toString('base64')}`;
}

/** Content hash of the logo (ETag for `/brand/logo.svg`). */
export function logoEtag(dir = brandDir()): string {
  return `"${createHash('sha256').update(logoBytes(dir)).digest('base64url').slice(0, 16)}"`;
}

/** Width / height of the logo artwork (SVG viewBox or PNG header), for aspect-correct boxes. */
export function logoAspect(dir = brandDir()): number {
  const f = logoFile(dir);
  const bytes = readFileSync(f.path);
  if (f.contentType === 'image/png') {
    const w = bytes.readUInt32BE(16);
    const h = bytes.readUInt32BE(20);
    return h > 0 ? w / h : 1;
  }
  const svg = bytes.toString('utf8');
  const vb = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  const w = Number(vb?.[1] ?? /\bwidth="([\d.]+)/.exec(svg)?.[1]);
  const h = Number(vb?.[2] ?? /\bheight="([\d.]+)/.exec(svg)?.[1]);
  return w > 0 && h > 0 ? w / h : 1;
}
