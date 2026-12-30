import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert as NativeAlert, FlatList, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type Reminder } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, formatDate, formatTime } from '@/i18n-core';
import { daysLabel } from '@/reminder-days';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

export default function Reminders() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const tr = t.reminders;
  const [items, setItems] = useState<Reminder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setItems((await session.features.reminders()).items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.me, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  const toggle = async (r: Reminder) => {
    try {
      const u = await session.features.setReminderActive(r.id, !r.active);
      setItems(items.map((x) => (x.id === r.id ? u : x)));
    } catch {
      setError(t.mobile.push.error);
    }
  };
  const remove = (r: Reminder) =>
    NativeAlert.alert(tr.confirmDelete, '', [
      { text: t.mobile.common.cancel, style: 'cancel' },
      {
        text: tr.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await session.features.deleteReminder(r.id);
            setItems(items.filter((x) => x.id !== r.id));
          } catch {
            setError(t.mobile.push.error);
          }
        },
      },
    ]);

  return (
    <FlatList
      data={items}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <Text style={styles.muted}>{tr.subtitle}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{tr.honest}</Text>
          <Button label={tr.newTitle} onPress={() => router.push('/reminders/new')} />
        </View>
      }
      ListEmptyComponent={<Text style={styles.muted}>{tr.empty}</Text>}
      renderItem={({ item }) => (
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
            {countryName(locale, item.destinationCode)}
          </Text>
          <Text
            style={styles.muted}
          >{`${daysLabel(t, item.daysOfWeek)} · ${item.timeOfDay} · ${item.timezone}`}</Text>
          <Text
            style={{
              color: item.active ? colors.brand : colors.muted,
              fontSize: 13,
              fontWeight: '600',
            }}
          >
            {item.active && item.nextRunAt
              ? format(tr.next, {
                  date: formatDate(locale, item.nextRunAt),
                  time: formatTime(locale, item.nextRunAt),
                })
              : tr.paused}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={item.active ? tr.pause : tr.resume}
                kind="secondary"
                onPress={() => void toggle(item)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={tr.delete} kind="secondary" onPress={() => remove(item)} />
            </View>
          </View>
        </Card>
      )}
    />
  );
}
