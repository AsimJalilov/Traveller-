import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type Alert } from '@/api-core';
import { useI18n } from '@/i18n';
import { useSession } from '@/session';
import { semantic, textStyle } from '@/theme';
import { DealCard } from '@/deal-card';
import { Button, Card, ErrorState, ListSection, Loading, SignInPrompt } from '@/ui';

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
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 16 }}
    >
      <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
        {t.alerts.subtitle}
      </Text>
      <Button label={t.alerts.newTitle} kind="filled" onPress={() => router.push('/alerts/new')} />
      {items.length === 0 ? (
        <Card style={{ gap: 6 }}>
          <Text style={[textStyle.headline, { color: semantic.label }]}>
            {t.alerts.empty.title}
          </Text>
        </Card>
      ) : (
        <ListSection>
          {items.map((item) => (
            <DealCard
              key={item.id}
              alert={item}
              onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: item.id } })}
            />
          ))}
        </ListSection>
      )}
    </ScrollView>
  );
}
