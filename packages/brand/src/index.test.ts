import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { brandDir, logoAspect, logoDataUri, logoEtag, logoFile, logoSvg } from './index';

const pkgDir = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(pkgDir, '../..');
const temps: string[] = [];
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});
const fixture = (files: Record<string, string | Buffer>) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'brand-'));
  temps.push(dir);
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: '@travelapp/brand' }));
  for (const [name, body] of Object.entries(files)) writeFileSync(path.join(dir, name), body);
  return dir;
};
// 1×2 px PNG header is enough for the accessor (it never decodes pixels).
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  Buffer.from('IHDR'),
  Buffer.from([0, 0, 0, 4, 0, 0, 0, 2]),
]);

describe('@travelapp/brand', () => {
  it('finds the package from any working directory inside the repo', () => {
    expect(brandDir(path.join(repo, 'apps/web'), {})).toBe(pkgDir);
    expect(brandDir(pkgDir, {})).toBe(pkgDir);
  });

  it('has exactly one logo file in the package (logo.svg or logo.png)', () => {
    const f = logoFile(pkgDir);
    expect(['logo.svg', 'logo.png']).toContain(f.name);
    expect(logoDataUri(pkgDir)).toMatch(/^data:image\/(svg\+xml|png);base64,/);
    expect(logoAspect(pkgDir)).toBeGreaterThan(1);
  });

  it('replacing the file changes what every accessor returns', () => {
    const a = fixture({ 'logo.svg': '<svg viewBox="0 0 300 100"><rect/></svg>' });
    const b = fixture({ 'logo.svg': '<svg viewBox="0 0 200 100"><circle/></svg>' });
    expect(logoSvg(a)).toContain('<rect/>');
    expect(logoSvg(b)).toContain('<circle/>');
    expect(logoEtag(a)).not.toBe(logoEtag(b));
    expect(logoAspect(a)).toBe(3);
    const p = fixture({ 'logo.png': png });
    expect(logoSvg(p)).toBeNull();
    expect(logoDataUri(p)).toMatch(/^data:image\/png;base64,/);
    expect(logoAspect(p)).toBe(2);
  });

  it('refuses neither or both logo files', () => {
    expect(() => logoFile(fixture({}))).toThrow(/Exactly one/);
    expect(() => logoFile(fixture({ 'logo.svg': '<svg/>', 'logo.png': png }))).toThrow(
      /Exactly one/,
    );
  });

  it('no other file embeds the logo artwork; the card renderer reads @travelapp/brand', () => {
    // The mark's path data: allowed only in the brand file and the separate favicon / app icon.
    const mark = 'M73.7051 0.0166016C75.7089';
    const allowed = new Set([
      path.join(pkgDir, 'logo.svg'),
      path.join(repo, 'apps/web/public/icon.svg'),
    ]);
    const skip = new Set(['node_modules', '.next', 'generated', '.expo', 'dist', '.turbo', '.netlify']);
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (skip.has(name)) continue;
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(svg|tsx?|jsx?|mjs|json|css|html)$/.test(name) && !allowed.has(full))
          if (readFileSync(full, 'utf8').includes(mark)) hits.push(path.relative(repo, full));
      }
    };
    walk(path.join(repo, 'apps'));
    walk(path.join(repo, 'packages'));
    expect(hits.filter((h) => !h.endsWith('index.test.ts'))).toEqual([]);
    const card = readFileSync(path.join(repo, 'apps/web/src/lib/travel-map/card.tsx'), 'utf8');
    expect(card).toContain("from '@travelapp/brand'");
    expect(card).not.toMatch(/icon\.svg|icon\.png|public\//);
  });
});
