import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Text } from '@/themed-text';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { TipCard } from '@/tip-card';
import type { MyTips } from '@/tips-api';
import { tipStatusText } from '@/tips-core';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

export default function MyTipsScreen() {
  const { t } = useI18n();
  const tt = t.tips;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<MyTips | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      setData(await session.tips.mine());
    } catch {
      setError(true);
    }
  }, [session.tips]);
  useFocusEffect(
    useCallback(() => {
      if (session.me) void load();
    }, [load, session.me]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={tt.errors.loadError} onRetry={() => void load()} />;
  if (!data) return <Loading />;
  return (
    <FlatList
      data={data.items}
      keyExtractor={(i) => i.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 8 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {tt.mine.title}
          </Text>
          <Text style={styles.muted}>
            {format(tt.mine.counters, { published: data.publishedCount, today: data.todayCount })}
          </Text>
          <Button label={tt.write} onPress={() => router.push('/tips/new')} />
        </View>
      }
      renderItem={({ item }) => (
        <View style={{ gap: 6 }}>
          <Text
            style={{
              fontWeight: '700',
              color: item.status === 'published' ? colors.success : colors.danger,
            }}
          >
            {item.status === 'published'
              ? `✓ ${tt.status.published}`
              : `⊘ ${tt.status.hidden} · ${tipStatusText(tt, item.statusReason)}`}
          </Text>
          <TipCard
            tip={item}
            onPress={() => router.push({ pathname: '/tips/[id]', params: { id: item.id } })}
          />
        </View>
      )}
      ListEmptyComponent={
        <Card style={{ gap: 10 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{tt.empty.mine}</Text>
          <Button label={tt.empty.mineCta} onPress={() => router.push('/tips/new')} />
        </Card>
      }
    />
  );
}
