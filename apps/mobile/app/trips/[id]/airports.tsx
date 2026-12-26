import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError, errorMessageKey, type PickableAirport, type TripDetail } from '@/api-core';
import { markAirportsChanged } from '@/airport-card';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, styles } from '@/ui';

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i');

/** Searchable list of published airports (full-screen sheet). */
function AirportPicker({
  visible,
  airports,
  onPick,
  onClose,
}: {
  visible: boolean;
  airports: PickableAirport[];
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const f = t.airportGuide.form;
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const n = fold(q.trim());
    return n
      ? airports.filter((a) =>
          fold(`${a.code} ${a.cityCode} ${a.name} ${a.city} ${a.countryName}`).includes(n),
        )
      : airports;
  }, [airports, q]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 48 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8 }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={f.search}
            accessibilityLabel={f.search}
            autoFocus
            autoCapitalize="characters"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={f.close}
            onPress={onClose}
            style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.muted, { paddingHorizontal: 16, paddingVertical: 8 }]}
        >
          {format(f.results, { n: shown.length })}
        </Text>
        <FlatList
          data={shown}
          keyExtractor={(a) => a.code}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={[styles.muted, { padding: 16 }]}>{format(f.notFound, { q })}</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => onPick(item.code)}
              style={{
                minHeight: 56,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <Text style={{ fontWeight: '700', color: colors.text }}>
                {`${item.city} — ${item.name} (${item.code})`}
              </Text>
              <Text style={styles.muted}>{item.countryName}</Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

/** "Hava limanları" for one trip: arrival airport (2+ published) and up to 2 change airports. */
export default function TripAirportsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const g = t.airportGuide;
  const f = g.form;
  const session = useSession();
  const router = useRouter();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [airports, setAirports] = useState<PickableAirport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [arrival, setArrival] = useState<string | null>(null);
  const [transits, setTransits] = useState<string[]>([]);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, list] = await Promise.all([
        session.more.trip(id, locale),
        session.more.airports(locale),
      ]);
      setTrip(d);
      setAirports(list.airports);
      setArrival(d.arrivalAirport);
      setTransits(d.transitAirports);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.more, id, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!trip) return <Loading />;

  const byCode = new Map(airports.map((a) => [a.code, a]));
  const label = (code: string) => {
    const a = byCode.get(code);
    return a ? `${a.city} — ${a.name} (${a.code})` : code;
  };
  const origin = trip.originAirport.toUpperCase();
  const pickable = airports.filter(
    (a) =>
      a.code !== origin &&
      a.cityCode !== origin &&
      !trip.arrivalOptions.includes(a.code) &&
      !transits.some((x, i) => x === a.code && i !== picking),
  );

  const save = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      await session.more.setTripAirports(
        id,
        { arrivalAirport: arrival, transitAirports: transits },
        locale,
      );
      markAirportsChanged(id);
      router.back();
    } catch (e) {
      setSaveError(e instanceof ApiError && e.status === 400 ? f.transitError : f.saveError);
    } finally {
      setBusy(false);
    }
  };

  const slot = (i: number) => {
    const code = transits[i];
    return (
      <View key={i} style={{ gap: 6 }}>
        <Text style={{ fontWeight: '600', color: colors.text }}>
          {i === 0 ? f.transit1 : f.transit2}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicking(i)}
            style={[styles.input, { flex: 1, justifyContent: 'center' }]}
          >
            <Text style={{ color: code ? colors.text : colors.muted }}>
              {code ? label(code) : f.choose}
            </Text>
          </Pressable>
          {code ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={f.remove}
              onPress={() => setTransits(transits.filter((_, j) => j !== i))}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close-circle" size={24} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: g.sectionTitle }} />
      <Card style={{ gap: 12 }}>
        <Text
          accessibilityRole="header"
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
        >
          {f.legend}
        </Text>
        <Text style={styles.muted}>{f.hint}</Text>
        {trip.arrivalOptions.length > 1 ? (
          <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={f.arrival}>
            <Text style={{ fontWeight: '600', color: colors.text }}>{f.arrival}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip
                radio
                label={f.arrivalAny}
                selected={arrival === null}
                onPress={() => setArrival(null)}
              />
              {trip.arrivalOptions.map((c) => (
                <Chip
                  key={c}
                  radio
                  label={byCode.get(c) ? `${byCode.get(c)?.name} (${c})` : c}
                  selected={arrival === c}
                  onPress={() => setArrival(c)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {slot(0)}
        {transits.length >= 1 ? slot(1) : null}
        {saveError ? <Notice tone="error" text={saveError} /> : null}
        <Button label={f.save} onPress={() => void save()} busy={busy} />
      </Card>
      <AirportPicker
        visible={picking !== null}
        airports={pickable}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          const next = [...transits];
          if (picking !== null) next[Math.min(picking, next.length)] = code;
          setTransits(next.slice(0, 2));
          setPicking(null);
        }}
      />
    </ScrollView>
  );
}
