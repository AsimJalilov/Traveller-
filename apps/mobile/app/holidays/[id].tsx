import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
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
import { Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

/** One published rest span: strip, reminder switch, visa chips and up to 6 trips. */
export default function HolidayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const h = t.holidays;
  const session = useSession();
  const [p, setP] = useState<HolidayPeriod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setP((await session.more.holiday(String(id), locale)).period);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, id, locale, t]);
  useEffect(() => {
    void load();
  }, [load]);

  if (error && !p) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!p) return <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <Stack.Screen options={{ title: p.name }} />
      <View style={{ gap: 4 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {p.name}
        </Text>
        {p.lunar ? <Text style={styles.muted}>{h.lunarTag}</Text> : null}
        <Text style={{ color: colors.text }}>{periodLine(h, locale, p)}</Text>
      </View>
      <Card style={{ gap: 12 }}>
        <HolidayDayStrip period={p} />
        <HolidayLegend />
      </Card>
      {session.me ? <HolidayReminderCard /> : null}
      {p.dealStatus === 'ok' ? session.me ? <HolidayDeals period={p} /> : <SignInPrompt /> : null}
      <NoDealsLine period={p} />
    </ScrollView>
  );
}
