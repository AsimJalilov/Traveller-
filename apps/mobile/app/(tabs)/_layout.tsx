import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { useI18n } from '@/i18n';
import { colors } from '@/theme';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ fontSize: 20, color }}>{glyph}</Text>;
  };

export default function TabsLayout() {
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t.mobile.tabs.explore, tabBarIcon: icon('🧭') }}
      />
      <Tabs.Screen
        name="search"
        options={{ title: t.mobile.tabs.search, tabBarIcon: icon('🔎') }}
      />
      <Tabs.Screen name="visa" options={{ title: t.mobile.tabs.visa, tabBarIcon: icon('📋') }} />
      <Tabs.Screen
        name="alerts"
        options={{ title: t.mobile.tabs.alerts, tabBarIcon: icon('🔔') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t.mobile.tabs.profile, tabBarIcon: icon('👤') }}
      />
    </Tabs>
  );
}
