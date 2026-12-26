import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sw = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');

describe('service worker (public/sw.js)', () => {
  it('precaches only the four static offline pages, never trip or personal pages', () => {
    expect(sw).toContain('const OFFLINE = LOCALES.map((l) => `/${l}/offline`);');
    expect(sw).toContain('cache.addAll(OFFLINE)');
    // The only cache writes are the offline pages; no runtime caching of responses.
    expect(sw.match(/cache\.(put|add|addAll)\(/g)).toEqual(['cache.addAll(']);
    expect(sw).not.toMatch(/trips|offline-pack/);
  });
});
