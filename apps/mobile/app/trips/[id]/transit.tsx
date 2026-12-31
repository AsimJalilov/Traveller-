import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey } from '@/api-core';
import { useI18n } from '@/i18n';
import { useSession } from '@/session';
import { semantic, textStyle } from '@/theme';
import { markTransitChanged, type HeldVisas, type TripTransit } from '@/transit-api';
import { HeldVisaChips, TransitResultList } from '@/transit-ui';
import { Button, Card, ErrorState, Loading, styles } from '@/ui';

/** Trip → Tranzit: per-connection results and the held-visa question (saved per trip). */
export default function TripTransitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const h = t.transit.held;
  const session = useSession();
  const [data, setData] = useState<TripTransit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useState<HeldVisas>({ visas: [], residence: [], none: false });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await session.transit.trip(id, locale);
      setData(r);
      if (r.held) setHeld(r.held);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.transit, id, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const save = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await session.transit.saveHeld(id, held);
      markTransitChanged(id);
      setStatus(h.saved);
      await load();
    } catch {
      setStatus(h.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 40 }}
    >
      <Stack.Screen options={{ title: t.transit.trip.row }} />
      <TransitResultList view={data} />
      <Card style={{ gap: 10 }}>
        <Text style={[textStyle.headline, { color: semantic.label }]}>{h.question}</Text>
        <HeldVisaChips value={held} onChange={setHeld} />
        <Text style={styles.muted}>{h.note}</Text>
        <View style={{ gap: 6 }}>
          <Button label={h.save} onPress={() => void save()} busy={busy} />
          {status ? (
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {status}
            </Text>
          ) : null}
        </View>
      </Card>
    </ScrollView>
  );
}
