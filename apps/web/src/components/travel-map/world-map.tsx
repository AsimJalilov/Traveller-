import { WORLD_MAP } from '@/lib/travel-map/map-svg';

/**
 * Static world map (no map library; decoration only, `aria-hidden` — the stats and lists carry
 * the content). Fills use colour tokens, so light and dark mode follow the theme. No animation.
 */
export function WorldMap({
  visited,
  home = null,
  className = '',
}: {
  visited: ReadonlySet<string>;
  /** Highlighted as "Ev ölkəsi" on the owner's own page only. */
  home?: string | null;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${WORLD_MAP.width} ${WORLD_MAP.height}`}
      aria-hidden
      focusable="false"
      className={`block h-auto w-full ${className}`.trim()}
    >
      <g className="stroke-surface" strokeWidth={0.6} strokeLinejoin="round">
        {Object.entries(WORLD_MAP.shapes).map(([code, d]) => (
          <path
            key={code}
            d={d}
            fillRule="evenodd"
            data-code={code}
            data-visited={visited.has(code) ? '1' : undefined}
            className={
              visited.has(code) ? 'fill-tint' : code === home ? 'fill-ink-400' : 'fill-ink-200'
            }
          />
        ))}
      </g>
    </svg>
  );
}
