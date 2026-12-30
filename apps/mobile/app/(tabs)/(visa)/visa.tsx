import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { errorMessageKey, type ChecklistSummary } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, styles } from '@/ui';

export default function VisaTab() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<ChecklistSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems((await session.features.checklists(session.passport, locale)).items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.passport, locale, t]);

  // Reload when coming back from a checklist, so progress is fresh.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      data={items}
      keyExtractor={(c) => c.destinationCode}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {t.visa.indexTitle}
          </Text>
          <Text style={styles.muted}>
            {format(t.visa.indexSubtitle, { passport: countryName(locale, session.passport) })}
          </Text>
          {session.me ? (
            <Button
              label={t.mobile.reminders.myReminders}
              kind="secondary"
              onPress={() => router.push('/reminders')}
            />
          ) : null}
          {session.me ? (
            <Button
              label={t.visaGuide.applications.title}
              kind="secondary"
              onPress={() => router.push('/visa/applications')}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={<Text style={styles.muted}>{t.visa.indexEmpty}</Text>}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/visa/[slug]', params: { slug: item.slug } })}
          style={({ pressed }) => [pressed && { opacity: 0.8 }]}
        >
          <Card style={{ gap: 6 }}>
            <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{item.name}</Text>
            <Text style={styles.muted}>
              {item.progress
                ? format(t.visa.progress, { done: item.progress.done, total: item.progress.total })
                : plural(locale, t.visa.items, item.itemCount)}
            </Text>
          </Card>
        </Pressable>
      )}
    />
  );
}
