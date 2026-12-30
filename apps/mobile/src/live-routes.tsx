import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { ApiError, type LiveRoutes, type LiveTransitLine } from './api-core';
import { useI18n } from './i18n';
import { format } from './i18n-core';
import { useSession } from './session';
import { colors } from './theme';
import { Button, styles } from './ui';

type Ion = React.ComponentProps<typeof Ionicons>['name'];
const ICON: Record<LiveTransitLine['kind'], Ion> = {
  bus: 'bus',
  metro: 'subway',
  rail: 'train',
  tram: 'train-outline',
  ferry: 'boat',
  other: 'navigate',
};

type State =
  | { s: 'idle' | 'loading' | 'error' | 'hidden' }
  | { s: 'done'; data: Extract<LiveRoutes, { status: 'ok' | 'empty' }> };

function LineRow({ line }: { line: LiveTransitLine }) {
  const { t } = useI18n();
  const l = t.airportGuide.live;
  const label = [line.vehicleName ?? l.vehicle[line.kind], line.shortName ?? line.name]
    .filter(Boolean)
    .join(' ');
  const meta = [
    line.departureTime && line.arrivalTime
      ? format(l.times, { from: line.departureTime, to: line.arrivalTime })
      : null,
    line.headsign ? format(l.towards, { headsign: line.headsign }) : null,
    line.stopCount !== null ? format(l.stops, { n: line.stopCount }) : null,
  ].filter(Boolean);
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 6 }} testID="live-route-line">
      <Ionicons name={ICON[line.kind]} size={18} color={colors.muted} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {line.color ? (
            <View
              style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: line.color }}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          ) : null}
          <Text style={{ fontWeight: '600', color: colors.text, flexShrink: 1 }}>{label}</Text>
        </View>
        {line.departureStop || line.arrivalStop ? (
          <Text style={{ color: colors.text }}>
            {[line.departureStop, line.arrivalStop].filter(Boolean).join(' → ')}
          </Text>
        ) : null}
        {meta.length ? (
          <Text style={[styles.muted, { fontSize: 13 }]}>{meta.join(' · ')}</Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * "Canlı marşrutlar (Google)" on the airport screen (`auto`) and trip airport cards (button).
 * Never shown offline; hidden when the service is off, capped or rate-limited.
 */
export function LiveRoutesBlock({
  code,
  direction = 'to_city',
  auto = false,
}: {
  code: string;
  direction?: 'to_city' | 'from_city';
  auto?: boolean;
}) {
  const { t, locale } = useI18n();
  const g = t.airportGuide;
  const l = g.live;
  const session = useSession();
  // Off unless the server turns it on (owner decision: no paid Routes API by default).
  const enabled = session.config?.features?.liveRoutes === true;
  const [state, setState] = useState<State>({ s: auto ? 'loading' : 'idle' });

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const data = await session.more.airportRoutes(code, locale, direction);
      return data.status === 'unavailable' ? { s: 'hidden' } : { s: 'done', data };
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 429)) return { s: 'hidden' };
      return { s: 'error' };
    }
  }, [session.more, code, locale, direction]);

  const load = useCallback(() => {
    setState({ s: 'loading' });
    void fetchState().then(setState);
  }, [fetchState]);

  useEffect(() => {
    if (!auto || !enabled) return;
    let live = true;
    void fetchState().then((v) => {
      if (live) setState(v);
    });
    return () => {
      live = false;
    };
  }, [auto, enabled, fetchState]);

  if (!enabled || state.s === 'hidden') return null;
  if (state.s === 'idle') return <Button kind="secondary" label={l.show} onPress={load} />;

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name="radio-outline" size={18} color={colors.brand} />
      <Text accessibilityRole="header" style={{ fontWeight: '700', color: colors.text, flex: 1 }}>
        {l.title}
      </Text>
    </View>
  );

  return (
    <View
      style={{ gap: 8, backgroundColor: colors.subtle, borderRadius: 12, padding: 12 }}
      testID="live-routes"
    >
      {header}
      <Text style={styles.muted}>{direction === 'to_city' ? l.toCity : l.fromCity}</Text>
      {state.s === 'loading' ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          accessibilityLiveRegion="polite"
        >
          <ActivityIndicator color={colors.brand} />
          <Text style={styles.muted}>{l.loading}</Text>
        </View>
      ) : null}
      {state.s === 'error' ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text }}>{l.error}</Text>
          <Button kind="secondary" label={l.retry} onPress={load} />
        </View>
      ) : null}
      {state.s === 'done' ? (
        <>
          {state.data.options.length === 0 ? (
            <Text style={{ color: colors.text }}>{l.empty}</Text>
          ) : null}
          {state.data.options.map((o, i) => (
            <View
              key={i}
              style={{
                backgroundColor: colors.card,
                borderRadius: 10,
                padding: 10,
                borderWidth: 1,
                borderColor: colors.border,
                gap: 2,
              }}
              testID="live-route-option"
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}
              >
                <Text style={{ fontWeight: '700', color: colors.text }}>
                  {`${format(l.option, { n: i + 1 })} · ${format(l.total, { n: o.durationMin })}`}
                </Text>
                <View
                  style={{
                    backgroundColor: colors.successBg,
                    borderRadius: 999,
                    paddingHorizontal: 8,
                  }}
                >
                  <Text style={{ fontSize: 12, color: colors.success, fontWeight: '600' }}>
                    {state.data.source === 'mock' ? l.mock : l.live}
                  </Text>
                </View>
              </View>
              {o.lines.map((line, j) => (
                <LineRow key={j} line={line} />
              ))}
              {o.walkMin > 0 ? (
                <Text style={[styles.muted, { fontSize: 13 }]}>
                  {format(l.walk, { n: o.walkMin })}
                </Text>
              ) : null}
              <Text style={[styles.muted, { fontSize: 13 }]}>
                {o.fare ? format(l.fare, { fare: o.fare.text }) : l.noFare}
              </Text>
            </View>
          ))}
          {state.data.drive ? (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              testID="live-drive"
            >
              <Ionicons name="car" size={18} color={colors.muted} />
              <Text style={{ color: colors.text, flex: 1 }}>
                {state.data.drive.distanceKm !== null
                  ? format(l.driveKm, {
                      n: state.data.drive.durationMin,
                      km: state.data.drive.distanceKm,
                    })
                  : format(l.drive, { n: state.data.drive.durationMin })}
              </Text>
            </View>
          ) : null}
          {state.data.options.length > 0 ? (
            <Text style={[styles.muted, { fontSize: 12 }]}>{l.hint}</Text>
          ) : null}
          <Text style={[styles.muted, { fontSize: 12, fontWeight: '600' }]}>{l.attribution}</Text>
          {state.data.mapsUrl ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${g.mapsDirections} ${g.newWindow}`}
              onPress={() => {
                if (state.data.mapsUrl) void Linking.openURL(state.data.mapsUrl);
              }}
              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Ionicons name="map-outline" size={16} color={colors.brand} />
              <Text style={{ color: colors.brand, fontWeight: '600' }}>{g.mapsDirections}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
