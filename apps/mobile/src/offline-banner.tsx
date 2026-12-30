import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { useI18n } from './i18n';
import { useSession } from './session';
import { colors } from './theme';

/**
 * Pinned under the header of every screen while the app started without network. Every screen
 * has its own banner, so the session remembers the announcement: once per offline period.
 * "Yenidən yoxla" retries config + me.
 */
export function OfflineBanner() {
  const { t } = useI18n();
  const session = useSession();
  const o = t.offlinePack;
  const { offline, offlineAnnounced } = session;
  useEffect(() => {
    if (!offline || offlineAnnounced.current) return;
    offlineAnnounced.current = true;
    AccessibilityInfo.announceForAccessibility(o.banner);
  }, [offline, offlineAnnounced, o.banner]);
  if (!offline) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 6,
        backgroundColor: colors.subtle,
      }}
    >
      <Ionicons name="cloud-offline-outline" size={20} color={colors.text} />
      <Text style={{ flex: 1, color: colors.text, lineHeight: 20 }}>{o.banner}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={o.retry}
        onPress={session.reload}
        hitSlop={8}
        style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: colors.brand, fontWeight: '700' }}>{o.retry}</Text>
      </Pressable>
    </View>
  );
}
