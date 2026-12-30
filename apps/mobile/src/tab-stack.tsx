import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { colors, semantic } from './theme';

/**
 * The stack inside one tab: iOS large title that collapses on scroll (headerLargeTitle; a
 * normal title on Android and web), solid grouped background, no hairline under the large title.
 */
export function TabStack({
  screen,
  title,
  headerRight,
}: {
  /** The tab's route file name, e.g. "index" or "visa". */
  screen: string;
  title: string;
  headerRight?: () => ReactNode;
}) {
  useColorScheme(); // re-render the header colours when the appearance changes
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerLargeTitleShadowVisible: false,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerLargeStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: semantic.label },
        headerLargeTitleStyle: { color: semantic.label },
        headerTintColor: semantic.tint,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name={screen} options={{ title, headerRight }} />
    </Stack>
  );
}
