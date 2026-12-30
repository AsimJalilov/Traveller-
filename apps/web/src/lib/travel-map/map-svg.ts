import worldMap from '@/lib/world-map.json';

/** The bundled Natural Earth shapes (`scripts/build-world-map.ts`), keyed by ISO alpha-2. */
export const WORLD_MAP = worldMap as {
  width: number;
  height: number;
  shapes: Record<string, string>;
};

/**
 * The static world map as an SVG document (share card image). Visited countries in `visited`,
 * everything else in `base`; no home-country highlight (the card never reveals the passport
 * country unless the user opted into the visa-free line).
 */
export function mapSvg(
  visited: ReadonlySet<string>,
  colors: { visited: string; base: string; border: string },
) {
  const paths = Object.entries(WORLD_MAP.shapes)
    .map(
      ([code, d]) =>
        `<path d="${d}" fill="${visited.has(code) ? colors.visited : colors.base}" fill-rule="evenodd"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORLD_MAP.width} ${WORLD_MAP.height}"><g stroke="${colors.border}" stroke-width="0.6" stroke-linejoin="round">${paths}</g></svg>`;
}
