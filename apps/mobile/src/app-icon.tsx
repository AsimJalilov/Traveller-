import Ionicons from '@expo/vector-icons/Ionicons';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

export type IonName = ComponentProps<typeof Ionicons>['name'];
export type SfName = Extract<ComponentProps<typeof SymbolView>['name'], string>;

/**
 * SF Symbol on iOS (expo-symbols), the matching Ionicon on Android and web. Decorative unless
 * the parent gives the control a label.
 */
export function AppIcon({
  sf,
  ion,
  size = 24,
  color,
}: {
  sf: SfName;
  ion: IonName;
  size?: number;
  color: ColorValue;
}) {
  const fallback = <Ionicons name={ion} size={size} color={color as string} />;
  return (
    <SymbolView
      name={{ ios: sf }}
      size={size}
      tintColor={color}
      type="monochrome"
      fallback={fallback}
    />
  );
}
