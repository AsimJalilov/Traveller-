import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, SectionList, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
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

/** More arrival choices than this (a whole country) open the searchable picker instead of chips. */
const ARRIVAL_CHIPS_MAX = 4;

/** Airports grouped by country, in the order given (the API sorts by country, then city). */
function byCountry(list: PickableAirport[]) {
  const out = new Map<string, PickableAirport[]>();
  for (const a of list) out.set(a.countryName, [...(out.get(a.countryName) ?? []), a]);
  return [...out.entries()].map(([title, data]) => ({ title, data }));
}

/**
 * Searchable list of published airports (full-screen sheet), grouped by country headers so a
 * list of 100+ European airports stays scannable. `anyLabel` adds a first "no preference" row.
 */
function AirportPicker({
  visible,
  airports,
  onPick,
  onClose,
  anyLabel,
}: {
  visible: boolean;
  airports: PickableAirport[];
  onPick: (code: string | null) => void;
  onClose: () => void;
  anyLabel?: string;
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
  const sections = useMemo(() => byCountry(shown), [shown]);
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
        {anyLabel && !q.trim() ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPick(null)}
            style={{
              minHeight: 56,
              paddingHorizontal: 16,
              justifyContent: 'center',
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              backgroundColor: colors.card,
            }}
          >
            <Text style={{ fontWeight: '700', color: colors.text }}>{anyLabel}</Text>
          </Pressable>
        ) : null}
        <SectionList
          sections={sections}
          keyExtractor={(a) => a.code}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled
          initialNumToRender={24}
          ListEmptyComponent={
            <Text style={[styles.muted, { padding: 16 }]}>{format(f.notFound, { q })}</Text>
          }
          renderSectionHeader={({ section }) => (
            <Text
              accessibilityRole="header"
              style={{
                paddingHorizontal: 16,
                paddingVertical: 6,
                backgroundColor: colors.bg,
                fontWeight: '700',
                color: colors.muted,
              }}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.city}, ${item.name}, ${item.code}`}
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
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

/**
 * "Hava limanları" for one trip: arrival airport (2+ published in the destination country: chips
 * for a few, the picker for many) and up to 2 change airports.
 */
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
  const [pickingArrival, setPickingArrival] = useState(false);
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
  // Default arrivals are the main city's airports (first option's city); a picked arrival frees
  // them for a change (BAK → MAD → AGP), as the server allows.
  const mainCity = byCode.get(trip.arrivalOptions[0] ?? '')?.cityCode;
  const isArrival = (a: PickableAirport) =>
    arrival
      ? a.code === arrival
      : !!mainCity && a.cityCode === mainCity && trip.arrivalOptions.includes(a.code);
  const pickable = airports.filter(
    (a) =>
      a.code !== origin &&
      a.cityCode !== origin &&
      !isArrival(a) &&
      !transits.some((x, i) => x === a.code && i !== picking),
  );
  const arrivalAirports = trip.arrivalOptions.flatMap((c) => byCode.get(c) ?? []);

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
        {trip.arrivalOptions.length > 1 && trip.arrivalOptions.length <= ARRIVAL_CHIPS_MAX ? (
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
        {trip.arrivalOptions.length > ARRIVAL_CHIPS_MAX ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontWeight: '600', color: colors.text }}>{f.arrival}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${f.arrival}: ${arrival ? label(arrival) : f.arrivalAny}`}
              onPress={() => setPickingArrival(true)}
              style={[styles.input, { justifyContent: 'center' }]}
            >
              <Text style={{ color: colors.text }}>{arrival ? label(arrival) : f.arrivalAny}</Text>
            </Pressable>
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
          if (picking !== null && code) next[Math.min(picking, next.length)] = code;
          setTransits(next.slice(0, 2));
          setPicking(null);
        }}
      />
      <AirportPicker
        visible={pickingArrival}
        airports={arrivalAirports}
        anyLabel={f.arrivalAny}
        onClose={() => setPickingArrival(false)}
        onPick={(code) => {
          setArrival(code);
          // A change airport cannot also be the arrival.
          if (code) setTransits(transits.filter((x) => x !== code));
          setPickingArrival(false);
        }}
      />
    </ScrollView>
  );
}
