import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert as NativeAlert, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { useI18n } from './i18n';
import {
  format,
  formatDate,
  formatDateTime,
  plural,
  type Locale,
  type Messages,
} from './i18n-core';
import {
  dayAsLocalNoon,
  formatPackSize,
  localDay,
  packAge,
  packCountdown,
  packRemovalDate,
  type PackCountdown,
  type PackEntry,
} from './offline-pack';
import { useSession } from './session';
import { colors } from './theme';
import { countdownColors } from './trip-status';
import { Button, Card, Notice, styles } from './ui';

/** Countdown text for pack dates, computed on the device. */
export function countdownLabel(t: Messages, locale: Locale, c: PackCountdown) {
  return c.kind === 'upcoming'
    ? plural(locale, t.trips.countdown.days, c.days)
    : t.trips.countdown[c.kind];
}

/** "Son yenilənmə: 26 dek, 14:05" in the current UI language (formatted on the device). */
export const updatedAt = (locale: Locale, iso: string) => formatDateTime(locale, iso);

/** "Oflayn" card on the trip screen (online): save, saved with time + size, refresh, view, remove. */
export function OfflinePackCard({
  tripId,
  ended,
  bare = false,
}: {
  tripId: string;
  ended: boolean;
  /** Inside a closed row of the trip screen: no card, no heading, tinted save button. */
  bare?: boolean;
}) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const o = t.offlinePack;
  const [error, setError] = useState<'saveError' | 'tooLarge' | null>(null);
  if (!session.packsSupported) return null;
  const entry = session.packs.find((p) => p.tripId === tripId) ?? null;
  const busy = session.packBusy.includes(tripId);
  // Ended trips cannot be saved any more (the server answers 409); only an existing pack shows.
  if (!entry && ended) return null;

  const save = async () => {
    setError(null);
    const r = await session.offlinePacks.save(tripId);
    if (r === 'tooLarge') setError('tooLarge');
    else if (r !== 'saved') setError('saveError');
  };
  const remove = () =>
    NativeAlert.alert(o.remove, o.removeConfirm, [
      { text: t.mobile.common.cancel, style: 'cancel' },
      {
        text: o.removeShort,
        style: 'destructive',
        onPress: () => void session.offlinePacks.remove(tripId),
      },
    ]);
  const view = () => router.push({ pathname: '/trips/offline/[id]', params: { id: tripId } });

  const Wrap = bare ? View : Card;
  return (
    <Wrap style={{ gap: 10 }}>
      {bare ? null : (
        <Text
          accessibilityRole="header"
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
        >
          {o.title}
        </Text>
      )}
      {!entry ? (
        ended ? null : (
          <>
            <Text style={styles.muted}>{o.intro}</Text>
            <Button
              label={busy ? o.saving : o.save}
              kind={bare ? 'tinted' : 'filled'}
              busy={busy}
              onPress={() => void save()}
            />
            <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{o.privacy}</Text>
          </>
        )
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="cloud-done-outline" size={20} color={colors.success} />
            <Text style={{ color: colors.success, fontWeight: '700' }}>{o.saved}</Text>
          </View>
          <Text style={styles.muted}>
            {busy
              ? o.refreshing
              : format(o.updated, {
                  time: updatedAt(locale, entry.generatedAt),
                  size: formatPackSize(locale, entry.bytes),
                })}
          </Text>
          {ended ? (
            <Text style={styles.muted}>
              {format(o.ended, {
                date: formatDate(locale, dayAsLocalNoon(packRemovalDate(entry.endDate))),
              })}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {!ended ? (
              <View style={{ flex: 1 }}>
                <Button
                  label={o.refresh}
                  kind="secondary"
                  disabled={busy}
                  onPress={() => void save()}
                />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Button label={o.view} kind="secondary" onPress={view} />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={remove}
            style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
          >
            <Text style={{ color: colors.danger, fontWeight: '600' }}>
              {ended ? o.removeShort : o.remove}
            </Text>
          </Pressable>
        </>
      )}
      {error ? (
        <>
          <Notice text={o[error]} tone="error" />
          <Button
            label={t.mobile.common.retry}
            kind="secondary"
            busy={busy}
            onPress={() => void save()}
          />
        </>
      ) : null}
    </Wrap>
  );
}

/** A saved pack in a list: flag, name, dates, device countdown, "Son yenilənmə", stale chip. */
export function OfflineTripRow({ entry, onPress }: { entry: PackEntry; onPress: () => void }) {
  const { t, locale } = useI18n();
  const o = t.offlinePack;
  const now = new Date();
  const cd = packCountdown(entry.startDate, entry.endDate, localDay(now));
  const c = countdownColors(cd.kind);
  const stale = packAge(entry.generatedAt, now).state === 'stale';
  const label = countdownLabel(t, locale, cd);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.title}, ${label}`}
      onPress={onPress}
    >
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Text style={{ fontSize: 28 }} accessibilityElementsHidden importantForAccessibility="no">
            {entry.flag}
          </Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              {entry.title}
            </Text>
            <Text style={styles.muted}>
              {`${formatDate(locale, dayAsLocalNoon(entry.startDate))} – ${formatDate(locale, dayAsLocalNoon(entry.endDate))}`}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: c.bg }]}>
            <Text style={[styles.badgeText, { color: c.text }]}>{label}</Text>
          </View>
        </View>
        <Text style={styles.muted}>
          {format(o.updatedShort, { time: updatedAt(locale, entry.generatedAt) })}
        </Text>
        {stale ? (
          <View
            style={[styles.badge, { backgroundColor: colors.warnBg, flexDirection: 'row', gap: 4 }]}
          >
            <Ionicons name="time-outline" size={14} color={colors.warnText} />
            <Text style={[styles.badgeText, { color: colors.warnText }]}>{o.staleChip}</Text>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

/** "Oflayn səfərlərim" (Səfərlərim while offline). */
export function OfflineTripsList() {
  const { t } = useI18n();
  const session = useSession();
  const router = useRouter();
  const o = t.offlinePack;
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={styles.h1}>
        {o.listTitle}
      </Text>
      {session.packs.length === 0 ? (
        <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Ionicons name="cloud-offline-outline" size={22} color={colors.muted} />
          <Text style={[styles.muted, { flex: 1 }]}>{o.emptyOffline}</Text>
        </Card>
      ) : (
        session.packs.map((p) => (
          <OfflineTripRow
            key={p.tripId}
            entry={p}
            onPress={() =>
              router.push({ pathname: '/trips/offline/[id]', params: { id: p.tripId } })
            }
          />
        ))
      )}
    </View>
  );
}

/** Explore / Profile while offline: "Oflayn səfərləriniz (2)" → the list. */
export function OfflineTripsCard() {
  const { t } = useI18n();
  const session = useSession();
  const router = useRouter();
  if (!session.offline || session.packs.length === 0) return null;
  const label = format(t.offlinePack.exploreCard, { count: session.packs.length });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push('/trips')}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name="cloud-done-outline" size={24} color={colors.success} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 17, fontWeight: '700' }}>
          {label}
        </Text>
        <Text style={{ color: colors.muted }}>→</Text>
      </Card>
    </Pressable>
  );
}

/** One-line notice after a refresh found the trip deleted. */
export function PackNotice() {
  const { t } = useI18n();
  const session = useSession();
  if (!session.packNotice) return null;
  return (
    <Pressable accessibilityRole="button" onPress={session.clearPackNotice}>
      <Notice text={t.offlinePack[session.packNotice]} />
    </Pressable>
  );
}
