import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  errorMessageKey,
  type Destination,
  type PassportOverview,
  type VisaType,
} from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, radii, semantic, textStyle, visaColors } from '@/theme';
import { AppIcon } from '@/app-icon';
import { OfflineTripsCard } from '@/offline-ui';
import { PassportBanner } from '@/passport-ui';
import { Chip, ErrorState, Loading, styles } from '@/ui';
import { WeekendSection } from '@/weekend-section';
import { NextHolidayCard } from '@/holiday-ui';
import { GuidesSection } from '@/guides-section';

/** Groups in the order shown: easiest entry first. */
const ORDER: VisaType[] = ['visa_free', 'visa_on_arrival', 'evisa', 'eta', 'visa_required'];

/** Extra group: visa required, but another country's valid visa is accepted. */
type GroupKey = VisaType | 'third';

export default function Explore() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Destination[] | null>(null);
  // All groups start closed: the list stays short and the visa groups come first (owner).
  const [open, setOpen] = useState<Set<GroupKey>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  // Passport validity: signed in with an expiry date only (banner + row chips).
  const [pv, setPv] = useState<PassportOverview | null>(null);
  const expiresOn = session.me?.passport?.expiresOn ?? null;
  useEffect(() => {
    let live = true;
    if (!session.me || !expiresOn) {
      setPv(null);
      return;
    }
    session.api
      .passportCheck(locale)
      .then((r) => live && setPv(r))
      .catch(() => live && setPv(null));
    return () => {
      live = false;
    };
  }, [session.api, session.me, expiresOn, locale, reloadToken]);
  const blocked = useMemo(() => new Set(pv?.blocked.map((b) => b.code) ?? []), [pv]);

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
      [...ORDER, 'third' as const]
        .map((type: GroupKey) => {
          const all = (items ?? []).filter((d) =>
            type === 'third' ? d.altEntry !== null : d.type === type,
          );
          return { type, total: all.length, data: open.has(type) ? all : [] };
        })
        .filter((s) => s.type !== 'third' || s.total > 0),
    [items, open],
  );

  const toggle = (type: GroupKey) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  const header = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
      <Text style={[textStyle.title2, { color: semantic.label }]} accessibilityRole="header">
        {t.mobile.explore.title}
      </Text>
      <OfflineTripsCard />
      {pv ? <PassportBanner blocked={pv.blocked.length} expired={pv.status === 'expired'} /> : null}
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

  if (error && !items)
    return (
      <View style={{ flex: 1 }}>
        {session.offline ? (
          <View style={{ padding: 16, paddingBottom: 0 }}>
            <OfflineTripsCard />
          </View>
        ) : null}
        <ErrorState message={error} onRetry={() => void load()} />
      </View>
    );
  if (!items) return <Loading />;

  return (
    <SectionList
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(d, i) => `${d.code}-${i}`}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      ListFooterComponent={
        <View style={{ paddingTop: 24, gap: 16 }}>
          <NextHolidayCard reloadToken={reloadToken} />
          <WeekendSection reloadToken={reloadToken} />
          <GuidesSection />
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            setReloadToken((n) => n + 1);
            await load();
            setRefreshing(false);
          }}
        />
      }
      renderSectionHeader={({ section }) => {
        const expanded = open.has(section.type);
        const third = section.type === 'third';
        const c = third ? { text: colors.brand } : visaColors[section.type as VisaType];
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => toggle(section.type)}
            style={({ pressed }) => [{ marginTop: 4 }, pressed && { opacity: 0.85 }]}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: 44,
                paddingVertical: 12,
                paddingHorizontal: 16,
                backgroundColor: semantic.secondaryGroupedBackground,
                borderRadius: radii.group,
                borderCurve: 'continuous',
              }}
            >
              <View
                style={{ width: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: c.text }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[textStyle.headline, { color: semantic.label }]}>
                  {third ? t.visaList.third.title : t.visaType[section.type as VisaType]}
                </Text>
                <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
                  {third ? t.visaList.third.desc : t.visaList.desc[section.type as VisaType]}
                </Text>
              </View>
              <Text style={[textStyle.body, { color: semantic.secondaryLabel }]}>
                {plural(locale, t.visaList.count, section.total)}
              </Text>
              <AppIcon
                sf={expanded ? 'chevron.up' : 'chevron.down'}
                ion={expanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={semantic.secondaryLabel}
              />
            </View>
          </Pressable>
        );
      }}
      renderSectionFooter={({ section }) =>
        section.type === 'third' && open.has('third') ? (
          <Text style={[styles.muted, { paddingHorizontal: 4 }]}>{t.visaList.third.rule}</Text>
        ) : null
      }
      renderItem={({ item, section }) => (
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>
                {item.name}
              </Text>
              {blocked.has(item.code) ? (
                <View
                  accessible
                  accessibilityLabel={t.passportValidity.blocked}
                  style={[styles.badge, { backgroundColor: colors.warnBg, paddingVertical: 2 }]}
                >
                  <Text style={[styles.badgeText, { color: colors.warnText }]}>
                    {`⚠ ${t.passportValidity.chip}`}
                  </Text>
                </View>
              ) : null}
            </View>
            {section.type === 'third' && item.altEntry ? (
              <Text style={styles.muted}>
                {format(t.visaList.third.visas, {
                  visas: item.altEntry.visas
                    .map((v) => t.visaList.visaNames[v as keyof typeof t.visaList.visaNames] ?? v)
                    .join(', '),
                })}
                {item.altEntry.maxStayDays
                  ? ` · ${format(t.visaList.stay, { count: item.altEntry.maxStayDays })}`
                  : ''}
              </Text>
            ) : item.maxStayDays ? (
              <Text style={styles.muted}>
                {format(t.visaList.stay, { count: item.maxStayDays })}
              </Text>
            ) : null}
          </View>
          <Text style={{ color: colors.muted }}>→</Text>
        </Pressable>
      )}
    />
  );
}
