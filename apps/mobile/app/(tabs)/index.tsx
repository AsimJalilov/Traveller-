import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, Text, View } from 'react-native';
import { errorMessageKey, type Destination, type VisaType } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, visaColors } from '@/theme';
import { Card, Chip, ErrorState, Loading, styles } from '@/ui';

/** Groups in the order shown: easiest entry first. */
const ORDER: VisaType[] = ['visa_free', 'visa_on_arrival', 'evisa', 'eta', 'visa_required'];

export default function Explore() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Destination[] | null>(null);
  const [open, setOpen] = useState<Set<VisaType>>(() => new Set(['visa_free']));
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await session.api.destinations(session.passport, locale, 'all');
      setItems(r.items);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.api, session.passport, locale, t]);

  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  const sections = useMemo(
    () =>
      ORDER.map((type) => {
        const all = (items ?? []).filter((d) => d.type === type);
        return { type, total: all.length, data: open.has(type) ? all : [] };
      }),
    [items, open],
  );

  const toggle = (type: VisaType) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  const header = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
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
      <Text style={styles.muted}>{t.visaList.subtitle}</Text>
    </View>
  );

  if (error && !items) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!items) return <Loading />;

  return (
    <SectionList
      sections={sections}
      keyExtractor={(d) => d.code}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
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
      renderSectionHeader={({ section }) => {
        const expanded = open.has(section.type);
        const c = visaColors[section.type];
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => toggle(section.type)}
            style={({ pressed }) => [{ marginTop: 8 }, pressed && { opacity: 0.85 }]}
          >
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: c.text }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
                  {t.visaType[section.type]}
                </Text>
                <Text style={{ color: c.text, fontWeight: '600' }}>
                  {plural(locale, t.visaList.count, section.total)}
                </Text>
                <Text style={styles.muted}>{t.visaList.desc[section.type]}</Text>
              </View>
              <Text style={{ fontSize: 18, color: colors.muted }}>{expanded ? '▴' : '▾'}</Text>
            </Card>
          </Pressable>
        );
      }}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/country/[slug]', params: { slug: item.slug } })}
          style={({ pressed }) => [
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 10,
              paddingHorizontal: 14,
              backgroundColor: colors.card,
              borderRadius: 12,
            },
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={{ fontSize: 26 }} accessibilityElementsHidden importantForAccessibility="no">
            {item.flag}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.name}</Text>
            {item.maxStayDays ? (
              <Text style={styles.muted}>
                {format(t.visaList.stay, { count: item.maxStayDays })}
              </Text>
            ) : null}
            {item.freshness.status === 'needs_review' ? (
              <Text style={{ color: colors.warnText, fontSize: 13 }}>
                {t.freshness.needsReview}
              </Text>
            ) : null}
          </View>
          <Text style={{ color: colors.muted }}>→</Text>
        </Pressable>
      )}
    />
  );
}
