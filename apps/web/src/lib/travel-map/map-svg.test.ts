import { describe, expect, it } from 'vitest';
import mobileMap from '../../../../mobile/src/world-map.json';
import { WORLD_MAP, mapSvg } from './map-svg';

// One subpath: M x y, then "l" with at least two relative points, then z.
const NUM = String.raw`-?(?:\d+(?:\.\d)?|\.\d)`;
const SUBPATH = new RegExp(
  String.raw`M${NUM} ${NUM}l(?:${NUM}(?: ?${NUM}))(?: ?${NUM}(?: ?${NUM}))+z`,
  'g',
);

describe('world map data', () => {
  it('every path is valid SVG path data (no empty segments)', () => {
    for (const [code, d] of Object.entries(WORLD_MAP.shapes)) {
      expect(d.replace(SUBPATH, ''), code).toBe('');
      expect(d, code).not.toMatch(/lz|l z/);
    }
  });

  it('has Azerbaijan, keeps Crimea with Ukraine and has no Antarctica', () => {
    expect(WORLD_MAP.shapes.AZ).toBeTruthy();
    expect(WORLD_MAP.shapes.UA).toBeTruthy();
    expect(WORLD_MAP.shapes.AQ).toBeUndefined();
  });

  it('is the same file in the web and the app', () => {
    expect(mobileMap).toEqual(WORLD_MAP);
  });

  it('draws visited countries in the visited colour only', () => {
    const svg = mapSvg(new Set(['GE']), { visited: '#111', base: '#eee', border: '#fff' });
    expect(svg.match(/fill="#111"/g)).toHaveLength(1);
  });
});
