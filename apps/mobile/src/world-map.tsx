import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, semantic } from './theme';
import WORLD from './world-map.json';

const SHAPES = Object.entries((WORLD as { shapes: Record<string, string> }).shapes);
const ASPECT = WORLD.width / WORLD.height;

/**
 * Static world map (Natural Earth 1:110m, public domain; same data as the web page and card).
 * Visited countries in the tint, the home country grey (own screen only), the rest neutral.
 * Decorative: the counts and the list carry the information.
 */
export const WorldMap = memo(function WorldMap({
  visited,
  home = null,
}: {
  visited: ReadonlySet<string>;
  home?: string | null;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: '100%', aspectRatio: ASPECT }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}>
        {SHAPES.map(([code, d]) => (
          <Path
            key={code}
            d={d}
            fill={
              visited.has(code) ? semantic.tint : code === home ? colors.muted : colors.borderStrong
            }
            stroke={semantic.secondaryGroupedBackground}
            strokeWidth={0.4}
          />
        ))}
      </Svg>
    </View>
  );
});
