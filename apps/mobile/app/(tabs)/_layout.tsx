import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { View } from 'react-native';
import { AppIcon, type IonName, type SfName } from '@/app-icon';
import { useI18n } from '@/i18n';
import { OfflineBanner } from '@/offline-banner';
import { colors, semantic } from '@/theme';

/** SF Symbol on iOS (filled when the tab is open), Ionicons on Android and web. */
const icon = (sf: SfName, sfOn: SfName, ion: IonName, ionOn: IonName) =>
  function TabIcon({
    color,
    focused,
    size,
  }: {
    color: ColorValue;
    focused: boolean;
    size: number;
  }) {
    return (
      <AppIcon sf={focused ? sfOn : sf} ion={focused ? ionOn : ion} size={size} color={color} />
    );
  };

/**
 * Five sections, same as the web (owner decision 30 Dec 2026): Kəşf et · Viza · Axtarış ·
 * Səfərlər · Qiymətlər. Each tab has its own stack with a large title; the profile opens from
 * the button in the Kəşf et header.
 */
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
        headerShown: false,
        tabBarActiveTintColor: semantic.tint,
        tabBarInactiveTintColor: semantic.secondaryLabel,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="(explore)"
        options={{
          title: t.mobile.tabs.explore,
          tabBarIcon: icon('safari', 'safari.fill', 'compass-outline', 'compass'),
        }}
      />
      <Tabs.Screen
        name="(visa)"
        options={{
          title: t.mobile.tabs.visa,
          tabBarIcon: icon('doc.text', 'doc.text.fill', 'document-text-outline', 'document-text'),
        }}
      />
      <Tabs.Screen
        name="(search)"
        options={{
          title: t.mobile.tabs.search,
          tabBarIcon: icon('magnifyingglass', 'magnifyingglass', 'search-outline', 'search'),
        }}
      />
      <Tabs.Screen
        name="(trips)"
        options={{
          title: t.mobile.tabs.trips,
          tabBarIcon: icon('suitcase', 'suitcase.fill', 'briefcase-outline', 'briefcase'),
        }}
      />
      <Tabs.Screen
        name="(alerts)"
        options={{
          title: t.mobile.tabs.alerts,
          tabBarIcon: icon('bell', 'bell.fill', 'notifications-outline', 'notifications'),
        }}
      />
    </Tabs>
  );
}
