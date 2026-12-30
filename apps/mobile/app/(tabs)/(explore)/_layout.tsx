import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { AppIcon } from '@/app-icon';
import { useI18n } from '@/i18n';
import { TabStack } from '@/tab-stack';
import { semantic } from '@/theme';

/** Kəşf et: large title with the profile button on the right (App Store pattern). */
export default function ExploreLayout() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <TabStack
      screen="index"
      title={t.mobile.tabs.explore}
      headerRight={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.mobile.tabs.profile}
          onPress={() => router.push('/profile')}
          hitSlop={8}
          style={({ pressed }) => [
            { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
            pressed && { opacity: 0.6 },
          ]}
        >
          <AppIcon
            sf="person.crop.circle"
            ion="person-circle-outline"
            size={30}
            color={semantic.tint}
          />
        </Pressable>
      )}
    />
  );
}
