import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { AppIcon, type IonName, type SfName } from '@/app-icon';
import { errorMessageKey, type TripList, type TripSummary } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, formatDate } from '@/i18n-core';
import { ledgerAppRoute, type SharedLedger } from '@/expenses-api';
import { OfflineTripsList, PackNotice } from '@/offline-ui';
import { TripPassportChip } from '@/passport-ui';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { countdownColors } from '@/trip-status';
import {
  Button,
  Card,
  ErrorState,
  ListRow,
  ListSection,
  Loading,
  SignInPrompt,
  styles,
} from '@/ui';

/** One trip as a list row: flag, name, dates, bought / booked words, countdown on the right. */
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
  const word = (on: boolean, onText: string, offText: string) =>
    `${on ? '✓' : '×'} ${on ? onText : offText}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${trip.display.range}, ${trip.display.countdown}`}
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, padding: 12 },
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <Text style={{ fontSize: 28 }} accessibilityElementsHidden importantForAccessibility="no">
        {trip.flag}
      </Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[textStyle.headline, { color: semantic.label }]}>{trip.name}</Text>
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
          {`${trip.display.range} · ${trip.display.nights}`}
        </Text>
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
          {`${word(trip.flightBought, tr.flightBought, tr.flightNotBought)}  ${word(trip.hotelBooked, tr.hotelBooked, tr.hotelNotBooked)}`}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {trip.countdown.kind !== 'ended' ? <TripPassportChip check={trip.passportCheck} /> : null}
          {saved ? (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Ionicons name="cloud-done-outline" size={14} color={colors.success} />
              <Text style={[textStyle.footnote, { color: colors.success }]}>
                {t.offlinePack.chip}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={[styles.badge, { backgroundColor: c.bg }]}>
        <Text style={[styles.badgeText, { color: c.text }]}>{trip.display.countdown}</Text>
      </View>
      <Text style={{ fontSize: 20, color: semantic.secondaryLabel }} accessibilityElementsHidden>
        {'›'}
      </Text>
    </Pressable>
  );
}

/** "Səyahət xəritənizə əlavə edək?" for ended trips; nothing is marked without a tap. */
function TripMapPrompts({
  prompts,
  onDone,
}: {
  prompts: NonNullable<TripList['travelMapPrompts']>;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const tm = t.travelMap;
  const session = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [extendBy, setExtendBy] = useState<Record<string, number>>({});
  const answer = async (tripId: string, a: 'add' | 'dismiss' | 'extend') => {
    setBusy(tripId);
    try {
      const r = await session.travelMap.answerTrip(tripId, a);
      if (r.status === 'already_marked') setExtendBy((p) => ({ ...p, [tripId]: r.extendBy }));
      else onDone();
    } catch {
      onDone();
    } finally {
      setBusy(null);
    }
  };
  return (
    <ListSection title={tm.trips.title}>
      {prompts.map((p) => {
        const more = extendBy[p.tripId] ?? (p.kind === 'extend' ? p.days : null);
        const name = countryName(locale, p.code);
        return (
          <View key={p.tripId} style={{ padding: 16, gap: 8 }}>
            <Text style={[textStyle.body, { color: semantic.label }]}>
              {p.kind === 'add'
                ? format(tm.trips.row, { country: name, month: formatDate(locale, p.startDate) })
                : format(tm.trips.already, { country: name })}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button
                kind="tinted"
                busy={busy === p.tripId}
                label={more !== null ? format(tm.trips.extend, { n: more }) : tm.trips.add}
                onPress={() => void answer(p.tripId, more !== null ? 'extend' : 'add')}
              />
              <Button
                kind="plain"
                label={tm.trips.dismiss}
                onPress={() => void answer(p.tripId, 'dismiss')}
              />
            </View>
          </View>
        );
      })}
    </ListSection>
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
    <View style={{ gap: 4 }}>
      <Button label={tr.weekendLink} kind="tinted" onPress={() => router.push('/')} />
      <Button label={tr.searchLink} kind="plain" onPress={() => router.push('/search')} />
    </View>
  );
  const empty = data.upcoming.length === 0 && data.past.length === 0;
  const rows = (list: TripSummary[]) =>
    list.map((item) => (
      <TripRow
        key={item.id}
        trip={item}
        saved={session.packs.some((p) => p.tripId === item.id)}
        onPress={() => open(item.id)}
      />
    ));
  const icon = (sf: SfName, ion: IonName) => (
    <AppIcon sf={sf} ion={ion} size={17} color={semantic.tint} />
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 22 }}
    >
      <View style={{ gap: 6 }}>
        <PackNotice />
        <Text
          style={[
            textStyle.subhead,
            data.usage.full
              ? { color: colors.warnText, fontWeight: '600' }
              : { color: semantic.secondaryLabel },
          ]}
        >
          {format(tr.usage, { used: data.usage.used, total: data.usage.limit }) +
            (data.usage.full ? ` · ${tr.usageFull}` : '')}
        </Text>
      </View>
      {empty ? (
        <Card style={{ gap: 12 }}>
          <Text style={[textStyle.headline, { color: semantic.label }]}>{tr.empty}</Text>
          <Text style={styles.muted}>{tr.emptyHint}</Text>
          {links}
        </Card>
      ) : (
        <>
          {data.upcoming.length === 0 ? (
            <View style={{ gap: 8 }}>
              <Text
                accessibilityRole="header"
                style={[textStyle.title3, { color: semantic.label }]}
              >
                {tr.upcoming}
              </Text>
              <Card style={{ gap: 12 }}>
                <Text style={styles.muted}>{tr.emptyUpcoming}</Text>
                {links}
              </Card>
            </View>
          ) : (
            <ListSection title={tr.upcoming}>{rows(data.upcoming)}</ListSection>
          )}
          {data.past.length > 0 ? (
            <ListSection title={tr.past}>{rows(data.past)}</ListSection>
          ) : null}
          {data.travelMapPrompts?.length ? (
            <TripMapPrompts prompts={data.travelMapPrompts} onDone={() => void load()} />
          ) : null}
        </>
      )}
      {shared.length > 0 ? (
        <ListSection title={t.expenses.shared.title}>
          {shared.map((l) => (
            <ListRow
              key={l.id}
              title={l.title}
              subtitle={`${l.dates} · ${l.owner}`}
              value={l.readOnly ? `${l.balance} · ${t.expenses.readOnlyBadge}` : l.balance}
              onPress={() => router.push(ledgerAppRoute({ kind: l.kind, id: l.subjectId }))}
            />
          ))}
        </ListSection>
      ) : null}
      <ListSection
        title={tr.more}
        footer={shared.length === 0 ? t.expenses.shared.empty : undefined}
      >
        <ListRow
          icon={icon('key', 'key-outline')}
          title={t.expenses.shared.joinByCode}
          subtitle={t.expenses.shared.title}
          onPress={() => router.push('/expenses/join')}
        />
        <ListRow
          icon={icon('doc.text', 'document-text-outline')}
          title={t.nav.claims}
          onPress={() => router.push('/claims')}
        />
      </ListSection>
    </ScrollView>
  );
}
