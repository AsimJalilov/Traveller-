import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type ClaimSummary } from '@/api-core';
import { useI18n } from '@/i18n';
import { format, formatDate } from '@/i18n-core';
import { formatMinor } from '@/money';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

export default function Claims() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<ClaimSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setItems((await session.more.claims()).items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, session.me, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  return (
    <FlatList
      data={items}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <Text style={styles.muted}>{t.mobile.claims.startOnWeb}</Text>
          <Button
            label={t.mobile.claims.openWeb}
            kind="secondary"
            onPress={() => void Linking.openURL(session.webUrl('/compensation', locale))}
          />
        </View>
      }
      ListEmptyComponent={<Text style={styles.muted}>{t.claim.list.empty}</Text>}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/claims/[id]', params: { id: item.id } })}
        >
          <Card style={{ gap: 6 }}>
            <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
              {`${item.fromIata} → ${item.toIata}`}
            </Text>
            <Text style={styles.muted}>
              {format(t.mobile.claims.flight, {
                flight: item.flightNumber,
                date: formatDate(locale, item.flightDate),
              })}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.brand, fontWeight: '600' }}>
                {t.claim.status[item.status]}
              </Text>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {formatMinor(locale, item.amountClaimed * 100, item.currency)}
              </Text>
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
