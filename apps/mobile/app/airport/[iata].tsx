import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey, type AirportGuide } from '@/api-core';
import { AirportCardView, TransitLineView } from '@/airport-card';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Card, ErrorState, Loading, styles } from '@/ui';

/** Full airport guide (published only): transit for the viewer's passport, transport, terminals. */
export default function AirportScreen() {
  const { iata } = useLocalSearchParams<{ iata: string }>();
  const { t, locale } = useI18n();
  const g = t.airportGuide;
  const session = useSession();
  const [data, setData] = useState<AirportGuide | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await session.more.airport(iata, locale));
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? g.notFound
          : t.mobile.common[errorMessageKey(e) ?? 'networkError'],
      );
    }
  }, [session.more, iata, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Stack.Screen
        options={{ title: format(g.pageTitle, { name: data.name, code: data.code }) }}
      />
      <Card style={{ gap: 4 }}>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 22, fontWeight: '800', color: colors.text }}
        >
          {format(g.pageTitle, { name: data.name, code: data.code })}
        </Text>
        <Text style={styles.muted}>
          {data.city ? `${data.city}, ` : ''}
          {data.countryName}
        </Text>
      </Card>
      <Card style={{ gap: 8 }}>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
        >
          {data.transitTitle}
        </Text>
        <TransitLineView transit={data.transit} officialUrl={data.officialUrl} />
        {data.cityNote ? <Text style={styles.muted}>{data.cityNote}</Text> : null}
      </Card>
      <Card>
        <AirportCardView card={{ ...data, role: null }} showTransit={false} liveRoutes="auto" />
      </Card>
    </ScrollView>
  );
}
