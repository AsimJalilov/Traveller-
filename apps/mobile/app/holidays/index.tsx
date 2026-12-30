import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type HolidayPeriod } from '@/api-core';
import {
  HolidayDayStrip,
  HolidayDeals,
  HolidayLegend,
  HolidayReminderCard,
  NoDealsLine,
  periodLine,
} from '@/holiday-ui';
import { useI18n } from '@/i18n';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

/** Bayram təqvimi: published rest spans with day strips; deals for signed-in users only. */
export default function HolidaysScreen() {
  const { t, locale } = useI18n();
  const h = t.holidays;
  const session = useSession();
  const router = useRouter();
  const [list, setList] = useState<HolidayPeriod[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList((await session.more.holidays(locale)).periods);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, locale, t]);
  useEffect(() => {
    void load();
  }, [load]);

  if (error && !list) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!list) return <Loading />;
  const featured = list.find((p) => p.dealStatus === 'ok')?.id;
  const years = [...new Set(list.map((p) => p.restStart.slice(0, 4)))];

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <View style={{ gap: 4 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {h.title}
        </Text>
        <Text style={styles.muted}>{h.subtitle}</Text>
      </View>
      {session.me ? <HolidayReminderCard /> : list.length ? <SignInPrompt /> : null}
      {list.length === 0 ? (
        <Card style={{ gap: 12 }}>
          <Text style={{ color: colors.text }}>{h.empty}</Text>
          <Button label={h.emptyNext} kind="secondary" onPress={() => router.push('/')} />
        </Card>
      ) : (
        <>
          <HolidayLegend />
          {years.map((y) => (
            <View key={y} style={{ gap: 12 }}>
              <Text
                style={{ fontSize: 20, fontWeight: '700', color: colors.text }}
                accessibilityRole="header"
              >
                {y}
              </Text>
              {list
                .filter((p) => p.restStart.startsWith(y))
                .map((p) => (
                  <Card key={p.id} style={{ gap: 10 }}>
                    <Text
                      style={{ fontSize: 18, fontWeight: '700', color: colors.text }}
                      accessibilityRole="header"
                    >
                      {p.name}
                    </Text>
                    {p.lunar ? <Text style={styles.muted}>{h.lunarTag}</Text> : null}
                    <Text style={{ color: colors.text }}>{periodLine(h, locale, p)}</Text>
                    <HolidayDayStrip period={p} />
                    {p.id === featured && session.me ? <HolidayDeals period={p} limit={3} /> : null}
                    {p.dealStatus === 'ok' && !session.me ? (
                      <Text style={styles.muted}>{h.signInPrompt}</Text>
                    ) : null}
                    <NoDealsLine period={p} />
                    <Button
                      label={p.dealStatus === 'ok' && session.me ? h.allDeals : h.details}
                      kind="secondary"
                      onPress={() =>
                        router.push({ pathname: '/holidays/[id]', params: { id: p.id } })
                      }
                    />
                  </Card>
                ))}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
