import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { VISA_FILTERS, errorMessageKey, type Destination, type VisaFilter } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Card, Chip, ErrorState, Loading, VisaBadge, styles } from '@/ui';

export default function Explore() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [filter, setFilter] = useState<VisaFilter>('easy');
  const [items, setItems] = useState<Destination[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await session.api.destinations(session.passport, locale, filter);
      setItems(r.items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.api, session.passport, locale, filter, t]);

  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {t.mobile.explore.title}
      </Text>
      {!session.me && session.config ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {session.config.passports.map((p) => (
            <Chip
              key={p}
              label={countryName(locale, p)}
              selected={session.passport === p}
              onPress={() => session.setGuestPassport(p)}
            />
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.muted}>
          {format(t.mobile.explore.passport, {
            flag: '',
            country: countryName(locale, session.passport),
          }).trim()}
        </Text>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {VISA_FILTERS.map((f) => (
          <Chip
            key={f}
            label={t.map.filters[f]}
            selected={filter === f}
            onPress={() => setFilter(f)}
          />
        ))}
      </View>
      {items ? (
        <Text style={styles.muted}>{plural(locale, t.mobile.explore.count, items.length)}</Text>
      ) : null}
    </View>
  );

  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  return (
    <FlatList
      data={items}
      keyExtractor={(d) => d.code}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      ListHeaderComponent={header}
      ListEmptyComponent={<Text style={styles.muted}>{t.destinations.empty}</Text>}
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
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/country/[slug]', params: { slug: item.slug } })}
          style={({ pressed }) => [pressed && { opacity: 0.8 }]}
        >
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text
              style={{ fontSize: 32 }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            >
              {item.flag}
            </Text>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
                {item.name}
              </Text>
              <View
                style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
              >
                <VisaBadge type={item.type} />
                {item.maxStayDays ? (
                  <Text style={styles.muted}>
                    {plural(locale, t.destinations.maxStay, item.maxStayDays)}
                  </Text>
                ) : null}
              </View>
              {item.freshness.status === 'needs_review' ? (
                <Text style={{ color: colors.warnText, fontSize: 13 }}>
                  {t.freshness.needsReview}
                </Text>
              ) : null}
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
