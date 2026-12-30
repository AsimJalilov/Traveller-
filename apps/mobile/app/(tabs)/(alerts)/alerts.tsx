import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { errorMessageKey, type Alert } from '@/api-core';
import { useI18n } from '@/i18n';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { DealCard } from '@/deal-card';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

export default function AlertsTab() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Alert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setItems((await session.features.alerts(locale)).items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.me, t, locale]);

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
      contentInsetAdjustmentBehavior="automatic"
      data={items}
      keyExtractor={(a) => a.id}
      contentContainerStyle={{ padding: 16, gap: 16 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {t.alerts.title}
          </Text>
          <Text style={styles.muted}>{t.alerts.subtitle}</Text>
          <Button label={t.alerts.newTitle} onPress={() => router.push('/alerts/new')} />
        </View>
      }
      ListEmptyComponent={
        <Card style={{ gap: 6 }}>
          <Text style={{ fontWeight: '600', color: colors.text }}>{t.alerts.empty.title}</Text>
        </Card>
      }
      renderItem={({ item }) => (
        <DealCard
          alert={item}
          onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: item.id } })}
        />
      )}
    />
  );
}
