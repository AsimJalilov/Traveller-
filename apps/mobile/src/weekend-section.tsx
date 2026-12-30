import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, View, useWindowDimensions } from 'react-native';
import { Text } from './themed-text';
import { ApiError, type WeekendTripsResult } from './api-core';
import { useI18n } from './i18n';
import { format, formatDayRange } from './i18n-core';
import { useSession } from './session';
import { colors, visaColors } from './theme';
import { TripOptionCard } from './trip-card';
import { Button, Card, Chip, Notice, styles } from './ui';

const CARD_GAP = 12;

/** Weekend trips block at the top of Explore. `reloadToken` changes on pull-to-refresh. */
export function WeekendSection({ reloadToken }: { reloadToken: number }) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [data, setData] = useState<WeekendTripsResult | null>(null);
  const [error, setError] = useState<'error' | 'rateLimited' | null>(null);
  const [selected, setSelected] = useState(0);
  const signedIn = session.me !== null;
  const cardWidth = Math.min(320, width - 56);

  const load = useCallback(async () => {
    if (!signedIn) return;
    setError(null);
    try {
      setData(await session.more.weekendTrips(locale));
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'rate_limited' ? 'rateLimited' : 'error');
    }
  }, [signedIn, session.more, locale]);

  useEffect(() => {
    setData(null);
    void load();
    // Reload on pull-to-refresh, sign-in, locale and currency changes.
  }, [load, reloadToken, session.me?.currency, session.me?.homeAirport]);

  if (!signedIn) {
    return (
      <Card style={{ gap: 12 }}>
        <Text style={{ color: colors.text, fontWeight: '600', lineHeight: 22 }}>
          {t.weekend.signInPrompt}
        </Text>
        <Button label={t.weekend.signIn} kind="secondary" onPress={() => router.push('/sign-in')} />
      </Card>
    );
  }

  const origin = data?.origin ?? session.me?.homeAirport ?? 'GYD';
  const heading = (
    <View style={{ gap: 4 }}>
      <Text
        style={{ fontSize: 20, fontWeight: '700', color: colors.text }}
        accessibilityRole="header"
      >
        {t.weekend.title}
      </Text>
      <Text style={styles.muted}>{format(t.weekend.subtitle, { origin })}</Text>
      <Text style={{ color: visaColors.visa_free.text, fontWeight: '600' }}>
        {t.weekend.visaFreeOnly}
      </Text>
    </View>
  );

  const seeMore = (w: { departDate: string; returnDate: string }) => (
    <Button
      label={t.weekend.seeMore}
      kind="plain"
      onPress={() =>
        router.push({
          pathname: '/search',
          params: { origin, departDate: w.departDate, returnDate: w.returnDate },
        })
      }
    />
  );

  let body: ReactNode;
  if (error) {
    body = (
      <Card style={{ gap: 12 }}>
        <Text style={styles.muted}>{t.weekend[error]}</Text>
        <Button label={t.mobile.common.retry} kind="secondary" onPress={() => void load()} />
      </Card>
    );
  } else if (!data) {
    body = (
      <View style={{ paddingVertical: 24 }} accessibilityLabel={t.mobile.common.loading}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  } else {
    const first = data.weekends[0];
    const week = data.weekends[Math.min(selected, data.weekends.length - 1)];
    if (!first || !week || data.weekends.every((w) => w.options.length === 0)) {
      body = (
        <Card style={{ gap: 12 }}>
          <Text style={styles.muted}>{t.weekend.emptyAll}</Text>
          {first ? seeMore(first) : null}
        </Card>
      );
    } else {
      body = (
        <View style={{ gap: 12 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
            accessibilityLabel={t.weekend.weekends}
          >
            {data.weekends.map((w, i) => (
              <Chip
                key={w.departDate}
                label={formatDayRange(locale, w.departDate, w.returnDate)}
                selected={i === selected}
                onPress={() => setSelected(i)}
              />
            ))}
          </ScrollView>
          {week.options.length === 0 ? (
            <Card style={{ gap: 12 }}>
              <Text style={styles.muted}>{t.weekend.empty}</Text>
            </Card>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardWidth + CARD_GAP}
              snapToAlignment="start"
              decelerationRate="fast"
              // Row items stretch to the tallest card, so all cards have the same height.
              contentContainerStyle={{ gap: CARD_GAP, alignItems: 'stretch' }}
            >
              {week.options.map((o) => (
                <View key={o.destinationCode} style={{ width: cardWidth }}>
                  <TripOptionCard trip={o} currency={data.currency} origin={data.origin} />
                </View>
              ))}
            </ScrollView>
          )}
          {seeMore(week)}
          {data.isMock ? <Notice text={t.search.results.mockNotice} /> : null}
        </View>
      );
    }
  }

  return (
    <View style={{ gap: 12, marginBottom: 8 }}>
      {heading}
      {body}
    </View>
  );
}
