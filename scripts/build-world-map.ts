/**
 * Builds the static world map for "Səyahət xəritəm" from Natural Earth (public domain,
 * https://www.naturalearthdata.com — official vector repo github.com/nvkelso/natural-earth-vector).
 * Run once when the source changes; the outputs are committed, nothing is fetched at runtime:
 *
 *   node scripts/build-world-map.ts ne_110m_admin_0_countries.geojson ne_50m_admin_0_countries.geojson
 *
 * Inputs (download them yourself from the repo's `geojson/` folder, default "de facto" view):
 *   1. 1:110m admin-0 countries → the shapes (Natural Earth I projection, Antarctica dropped).
 *   2. 1:50m admin-0 countries → only the CONTINENT of every country (incl. small states that
 *      have no shape at 1:110m), for the "Regionlar" stats.
 *
 * Border policy (owner decision 4, spec docs/specs/2026-12-31-travel-map.md): countries are drawn
 * within their internationally recognised borders where Natural Earth's default view differs —
 *   - Azerbaijan: NE's admin-0 shape already includes Nagorno-Karabakh and Nakhchivan (checked).
 *   - Crimea: the Crimea ring of NE's Russia shape is moved to Ukraine (no geometry invented).
 *   - "N. Cyprus" is merged into Cyprus and "Somaliland" into Somalia.
 *   - Shapes without a row in our Country table (Kosovo, Taiwan, W. Sahara, Palestine, …) stay as
 *     neutral, unlabelled shapes. The owner checks the map before release.
 *
 * Outputs: apps/web/src/lib/world-map.json, apps/mobile/src/world-map.json (same file) and
 * packages/core/src/travel-map/continents.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

type Ring = [number, number][];
type Polygon = Ring[];
interface Feature {
  properties: Record<string, string | number | null>;
  geometry:
    { type: 'Polygon'; coordinates: Polygon } | { type: 'MultiPolygon'; coordinates: Polygon[] };
}

const [input110, input50] = process.argv.slice(2);
if (!input110 || !input50) {
  console.error('usage: node scripts/build-world-map.ts <ne_110m.geojson> <ne_50m.geojson>');
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, '..');
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as { features: Feature[] };

/** ISO alpha-2 of a Natural Earth feature (EH variant fixes France/Norway), merges applied. */
function iso2(p: Feature['properties']): string | null {
  const a3 = String(p.ADM0_A3 ?? '');
  if (a3 === 'CYN') return 'CY';
  if (a3 === 'SOL') return 'SO';
  const code = String(p.ISO_A2_EH ?? p.ISO_A2 ?? '');
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

// Natural Earth I projection (Šavrič, Patterson, Jenny 2011).
function project(lon: number, lat: number): [number, number] {
  const l = (lon * Math.PI) / 180;
  const p = (lat * Math.PI) / 180;
  const p2 = p * p;
  const p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [x, y];
}

const WIDTH = 1000;
const LAT_TOP = 84;
const LAT_BOTTOM = -58;
const xMax = project(180, 0)[0];
const scale = WIDTH / (2 * xMax);
const yTop = project(0, LAT_TOP)[1];
const yBottom = project(0, LAT_BOTTOM)[1];
const HEIGHT = Math.round((yTop - yBottom) * scale);

// One decimal in a 1000-wide box; relative "l" segments keep the file small (~60 KB).
const r1 = (n: number) => Math.round(n * 10);
const num = (tenths: number) => {
  const s = (tenths / 10).toString();
  return s.startsWith('0.') ? s.slice(1) : s.startsWith('-0.') ? `-${s.slice(2)}` : s;
};
function ringPath(ring: Ring): string {
  const pts = ring.map(([lon, lat]) => {
    const [x, y] = project(lon, Math.max(LAT_BOTTOM, Math.min(LAT_TOP, lat)));
    return [r1((x + xMax) * scale), r1((yTop - y) * scale)] as const;
  });
  const [first, ...rest] = pts;
  if (!first) return '';
  let d = `M${num(first[0])} ${num(first[1])}l`;
  let [px, py] = first;
  const segs: string[] = [];
  for (const [x, y] of rest) {
    if (x === px && y === py) continue;
    const dx = num(x - px);
    const dy = num(y - py);
    segs.push(`${dx}${dy.startsWith('-') ? '' : ' '}${dy}`);
    [px, py] = [x, y];
  }
  // A ring that collapses to under 3 distinct points at this precision is invisible: drop it
  // (an empty "l" is an SVG parse error).
  if (segs.length < 2) return '';
  d += segs.join(' ').replace(/ -/g, '-');
  return `${d}z`;
}

const isCrimea = (ring: Ring) =>
  ring.every(([lon, lat]) => lon > 32 && lon < 37 && lat > 44 && lat < 46.3);

const shapes = new Map<string, Polygon[]>();
const add = (code: string, poly: Polygon) => shapes.set(code, [...(shapes.get(code) ?? []), poly]);
for (const f of read(input110).features) {
  const code = iso2(f.properties);
  if (!code || code === 'AQ') continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    const outer = poly[0];
    if (code === 'RU' && outer && isCrimea(outer)) add('UA', poly);
    else add(code, poly);
  }
}
if (!(shapes.get('UA') ?? []).some((p) => p[0] && isCrimea(p[0])))
  throw new Error('Crimea ring not found in the Russia shape: check the source file');

const map = {
  source: 'Natural Earth 1:110m admin-0 countries (public domain), Natural Earth I projection',
  width: WIDTH,
  height: HEIGHT,
  shapes: Object.fromEntries(
    [...shapes.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, polys]) => [code, polys.flatMap((poly) => poly.map(ringPath)).join('')]),
  ),
};
const json = `${JSON.stringify(map)}\n`;
for (const out of ['apps/web/src/lib/world-map.json', 'apps/mobile/src/world-map.json'])
  writeFileSync(path.join(root, out), json);

const CONTINENT: Record<string, string> = {
  Europe: 'europe',
  Asia: 'asia',
  Africa: 'africa',
  'North America': 'north_america',
  'South America': 'south_america',
  Oceania: 'oceania',
};
// Island states Natural Earth files under "Seven seas (open ocean)".
const OVERRIDE: Record<string, string> = { MU: 'africa', SC: 'africa', MV: 'asia' };
const continents = new Map<string, string>();
for (const f of read(input50).features) {
  const code = iso2(f.properties);
  if (!code || continents.has(code)) continue;
  const c = OVERRIDE[code] ?? CONTINENT[String(f.properties.CONTINENT)];
  if (c) continents.set(code, c);
}
const ts = `// Generated by scripts/build-world-map.ts from Natural Earth 1:50m (CONTINENT). Do not edit.
import type { Continent } from './types';

export const COUNTRY_CONTINENT: Readonly<Record<string, Continent>> = {
${[...continents.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([code, c]) => `  ${code}: '${c}',`)
  .join('\n')}
};
`;
writeFileSync(path.join(root, 'packages/core/src/travel-map/continents.ts'), ts);
console.log(
  `shapes ${shapes.size}, ${(json.length / 1024).toFixed(0)} KB, ${WIDTH}×${HEIGHT}; continents ${continents.size}`,
);
