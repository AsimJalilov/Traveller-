import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { View, type ColorValue } from 'react-native';
import { useI18n } from '@/i18n';
import { OfflineBanner } from '@/offline-banner';
import { colors } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Outline icon, filled when the tab is open. */
const icon = (name: IconName, focusedName: IconName) =>
  function TabIcon({
    color,
    focused,
    size,
  }: {
    color: ColorValue;
    focused: boolean;
    size: number;
  }) {
    return <Ionicons name={focused ? focusedName : name} size={size} color={color as string} />;
  };

export default function TabsLayout() {
  const { t } = useI18n();
  return (
    <Tabs
      screenLayout={({ children }) => (
        <View style={{ flex: 1 }}>
          <OfflineBanner />
          {children}
        </View>
      )}
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t.mobile.tabs.explore, tabBarIcon: icon('compass-outline', 'compass') }}
      />
      <Tabs.Screen
        name="search"
        options={{ title: t.mobile.tabs.search, tabBarIcon: icon('search-outline', 'search') }}
      />
      <Tabs.Screen
        name="visa"
        options={{
          title: t.mobile.tabs.visa,
          tabBarIcon: icon('document-text-outline', 'document-text'),
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: t.mobile.tabs.alerts,
          tabBarIcon: icon('notifications-outline', 'notifications'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t.mobile.tabs.profile, tabBarIcon: icon('person-outline', 'person') }}
      />
    </Tabs>
  );
}
