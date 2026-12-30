import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, SectionList, Text, View } from 'react-native';
import { errorMessageKey, type TripList, type TripSummary } from '@/api-core';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { ledgerAppRoute, type SharedLedger } from '@/expenses-api';
import { OfflineTripsList, PackNotice } from '@/offline-ui';
import { TripPassportChip } from '@/passport-ui';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { countdownColors } from '@/trip-status';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

function TripRow({
  trip,
  onPress,
  saved,
}: {
  trip: TripSummary;
  onPress: () => void;
  /** An offline pack of this trip is on the phone. */
  saved: boolean;
}) {
  const { t } = useI18n();
  const tr = t.trips;
  const c = countdownColors(trip.countdown.kind);
  const chip = (on: boolean, onText: string, offText: string) => (
    <View
      style={[
        styles.badge,
        { backgroundColor: on ? colors.successBg : '#eef0f3', flexDirection: 'row', gap: 4 },
      ]}
    >
      <Text style={[styles.badgeText, { color: on ? colors.success : colors.muted }]}>
        {`${on ? '✓' : '×'} ${on ? onText : offText}`}
      </Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${trip.display.range}, ${trip.display.countdown}`}
      onPress={onPress}
    >
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Text style={{ fontSize: 28 }} accessibilityElementsHidden importantForAccessibility="no">
            {trip.flag}
          </Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{trip.name}</Text>
            <Text style={styles.muted}>{`${trip.display.range} · ${trip.display.nights}`}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: c.bg }]}>
            <Text style={[styles.badgeText, { color: c.text }]}>{trip.display.countdown}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {chip(trip.flightBought, tr.flightBought, tr.flightNotBought)}
          {chip(trip.hotelBooked, tr.hotelBooked, tr.hotelNotBooked)}
          {trip.countdown.kind !== 'ended' ? <TripPassportChip check={trip.passportCheck} /> : null}
          {saved ? (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: colors.successBg,
                  flexDirection: 'row',
                  gap: 4,
                  alignItems: 'center',
                },
              ]}
            >
              <Ionicons name="cloud-done-outline" size={14} color={colors.success} />
              <Text style={[styles.badgeText, { color: colors.success }]}>
                {t.offlinePack.chip}
              </Text>
            </View>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}

export default function Trips() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const tr = t.trips;
  const [data, setData] = useState<TripList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<SharedLedger[]>([]);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setData(await session.more.trips(locale));
      // Ledgers of other people's trips this user joined ("Paylaşılan xərclər").
      setShared((await session.expenses.shared().catch(() => ({ ledgers: [] }))).ledgers);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, session.expenses, session.me, locale, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Started without network: the packs saved on this phone, not "sign in".
  if (session.offline && !session.me)
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 10 }}
      >
        <OfflineTripsList />
      </ScrollView>
    );
  if (!session.me) return <SignInPrompt />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const open = (id: string) => router.push({ pathname: '/trips/[id]', params: { id } });
  const links = (
    <View style={{ gap: 10 }}>
      <Button label={tr.weekendLink} onPress={() => router.push('/')} />
      <Button label={tr.searchLink} kind="secondary" onPress={() => router.push('/search')} />
    </View>
  );
  const empty = data.upcoming.length === 0 && data.past.length === 0;
  const sections = [
    { key: 'upcoming', title: tr.upcoming, data: data.upcoming },
    ...(data.past.length > 0 ? [{ key: 'past', title: tr.past, data: data.past }] : []),
  ];

  return (
    <SectionList
      contentInsetAdjustmentBehavior="automatic"
      sections={empty ? [] : sections}
      keyExtractor={(trip) => trip.id}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={{ gap: 6, paddingBottom: 6 }}>
          <PackNotice />
          <Text style={styles.muted}>{tr.subtitle}</Text>
          <Text
            style={{
              color: data.usage.full ? colors.warnText : colors.text,
              fontWeight: '600',
            }}
          >
            {format(tr.usage, { used: data.usage.used, total: data.usage.limit }) +
              (data.usage.full ? ` · ${tr.usageFull}` : '')}
          </Text>
        </View>
      }
      ListEmptyComponent={
        <Card style={{ gap: 12 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{tr.empty}</Text>
          <Text style={styles.muted}>{tr.emptyHint}</Text>
          {links}
        </Card>
      }
      renderSectionHeader={({ section }) => (
        <View style={{ gap: 10, paddingTop: 8 }}>
          <Text accessibilityRole="header" style={styles.label}>
            {section.title}
          </Text>
          {section.key === 'upcoming' && section.data.length === 0 ? (
            <Card style={{ gap: 12 }}>
              <Text style={styles.muted}>{tr.emptyUpcoming}</Text>
              {links}
            </Card>
          ) : null}
        </View>
      )}
      renderItem={({ item }) => (
        <TripRow
          trip={item}
          saved={session.packs.some((p) => p.tripId === item.id)}
          onPress={() => open(item.id)}
        />
      )}
      ListFooterComponent={
        <View style={{ gap: 10, paddingTop: 16 }}>
          <Text accessibilityRole="header" style={styles.label}>
            {t.expenses.shared.title}
          </Text>
          {shared.length === 0 && <Text style={styles.muted}>{t.expenses.shared.empty}</Text>}
          {shared.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              onPress={() => router.push(ledgerAppRoute({ kind: l.kind, id: l.subjectId }))}
            >
              <Card style={{ gap: 4 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
                  {l.title}
                </Text>
                <Text style={styles.muted}>{`${l.dates} · ${l.owner}`}</Text>
                <Text
                  style={{
                    fontWeight: '600',
                    color:
                      l.direction === 'owes'
                        ? colors.danger
                        : l.direction === 'owed'
                          ? colors.success
                          : colors.text,
                  }}
                >
                  {l.readOnly ? `${l.balance} · ${t.expenses.readOnlyBadge}` : l.balance}
                </Text>
              </Card>
            </Pressable>
          ))}
          <Button
            label={t.expenses.shared.joinByCode}
            kind="secondary"
            onPress={() => router.push('/expenses/join')}
          />
        </View>
      }
    />
  );
}
