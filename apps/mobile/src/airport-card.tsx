import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, View } from 'react-native';
import { Text } from './themed-text';
import type { AirportCard, AirportTransit, AirportTransportRow } from './api-core';
import { format } from './i18n-core';
import { LiveRoutesBlock } from './live-routes';
import { airportDirectionsUrl } from './maps';
import { useI18n } from './i18n';
import { colors, themed } from './theme';
import { styles } from './ui';

const changedTrips = new Set<string>();
/** The airports screen saved picks for this trip (the trip screen reloads on focus). */
export const markAirportsChanged = (tripId: string) => void changedTrips.add(tripId);
export const takeAirportsChanged = (tripId: string) => changedTrips.delete(tripId);

type Ion = React.ComponentProps<typeof Ionicons>['name'];

const TRANSIT: Record<
  AirportTransit['kind'],
  {
    icon: Ion;
    key: 'airsideOk' | 'conditional' | 'visaRequired' | 'unknown';
    color: string;
    bg: string;
  }
> = themed(() => ({
  airside_ok: {
    icon: 'checkmark-circle',
    key: 'airsideOk',
    color: colors.success,
    bg: colors.successBg,
  },
  conditional: {
    icon: 'alert-circle',
    key: 'conditional',
    color: colors.warnText,
    bg: colors.warnBg,
  },
  visa_required: {
    icon: 'close-circle',
    key: 'visaRequired',
    color: colors.dangerText,
    bg: colors.dangerBg,
  },
  unknown: { icon: 'help-circle', key: 'unknown', color: colors.muted, bg: colors.subtle },
}));

const KIND_ICON: Record<AirportTransportRow['kind'], Ion> = {
  metro: 'subway',
  rail: 'train',
  bus: 'bus',
  shuttle: 'bus-outline',
  taxi: 'car',
  other: 'navigate',
};

function ExtLink({
  url,
  label,
  offline,
  icon = 'open-outline',
}: {
  url: string;
  label: string;
  offline?: boolean;
  icon?: Ion;
}) {
  const { t } = useI18n();
  const g = t.airportGuide;
  const text = offline ? `${label} ${g.needsNetwork}` : label;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${text} ${g.newWindow}`}
      onPress={() => void Linking.openURL(url)}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Ionicons name={icon} size={16} color={colors.brand} />
      <Text style={{ color: colors.brand, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

/**
 * "Xəritədə bax (Google Maps)": a prominent button that opens the universal Google Maps
 * directions URL. Android / iOS hand it to the Google Maps app when installed, else the browser
 * opens it. No embedded map and no native map library in the app.
 */
export function MapsButton({ url, offline }: { url: string; offline?: boolean }) {
  const { t } = useI18n();
  const g = t.airportGuide;
  const label = offline ? `${g.map.app} ${g.needsNetwork}` : g.map.app;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label} ${g.newWindow}`}
      accessibilityHint={g.map.appHint}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      testID="airport-maps-button"
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.brand,
        backgroundColor: colors.brandSoft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="map" size={20} color={colors.brand} />
      <Text style={{ color: colors.brand, fontWeight: '700', flexShrink: 1, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The transit line: icon + words (never colour only), conditions, disclaimer. */
export function TransitLineView({
  transit,
  officialUrl,
  offline,
}: {
  transit: AirportTransit;
  officialUrl: string | null;
  offline?: boolean;
}) {
  const { t } = useI18n();
  const g = t.airportGuide;
  const s = TRANSIT[transit.kind];
  return (
    <View style={{ gap: 6 }} testID="transit-line">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: s.bg,
          borderRadius: 12,
          padding: 10,
        }}
      >
        <Ionicons name={s.icon} size={20} color={s.color} />
        <Text style={{ color: s.color, fontWeight: '700', flex: 1 }}>{g.transit[s.key]}</Text>
      </View>
      {transit.kind !== 'unknown' && transit.conditions ? (
        <Text style={{ color: colors.text, lineHeight: 20 }}>{transit.conditions}</Text>
      ) : null}
      {transit.kind !== 'unknown' && transit.maxHours !== null ? (
        <Text style={styles.muted}>{format(g.transit.maxHours, { n: transit.maxHours })}</Text>
      ) : null}
      {transit.kind !== 'unknown' && transit.sourceUrl ? (
        <ExtLink url={transit.sourceUrl} label={g.source} offline={offline} />
      ) : officialUrl ? (
        <ExtLink url={officialUrl} label={g.officialSite} offline={offline} />
      ) : null}
      <Text style={[styles.muted, { fontSize: 13 }]}>{g.transit.disclaimer}</Text>
    </View>
  );
}

function TransportLine({ row, offline }: { row: AirportTransportRow; offline?: boolean }) {
  const { t } = useI18n();
  const g = t.airportGuide;
  return (
    <View
      style={{ gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}
      testID="transport-row"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={KIND_ICON[row.kind]} size={18} color={colors.muted} />
        <Text style={{ fontWeight: '600', color: colors.text, flex: 1 }}>
          {row.title || g.kind[row.kind]}
        </Text>
        {row.durationMin !== null ? (
          <Text style={styles.muted}>{format(g.duration, { n: row.durationMin })}</Text>
        ) : null}
      </View>
      {row.text ? <Text style={{ color: colors.text, lineHeight: 20 }}>{row.text}</Text> : null}
      {row.price ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
          accessible
          accessibilityLabel={format(g.priceSr, { range: row.price.text })}
        >
          <Text style={{ fontWeight: '700', color: colors.text }}>{row.price.text}</Text>
          <View style={{ backgroundColor: colors.subtle, borderRadius: 999, paddingHorizontal: 8 }}>
            <Text style={{ fontSize: 12, color: colors.muted }}>{g.approx}</Text>
          </View>
          {row.price.userText ? (
            <Text style={styles.muted}>{format(g.approxUser, { amount: row.price.userText })}</Text>
          ) : null}
        </View>
      ) : (
        <Text style={styles.muted}>{g.noPrice}</Text>
      )}
      {row.officialUrl ? (
        <ExtLink url={row.officialUrl} label={g.officialSite} offline={offline} />
      ) : null}
    </View>
  );
}

/**
 * One airport card (trip screen: compact; airport screen and pack: full). Transit line only on
 * the change-airport role (or always on the full airport screen).
 */
export function AirportCardView({
  card,
  compact,
  showTransit,
  offline,
  onMore,
  liveRoutes,
}: {
  card: AirportCard;
  compact?: boolean;
  showTransit?: boolean;
  offline?: boolean;
  onMore?: () => void;
  /** Live Google routes: loaded on view (`auto`) or on tap (`button`); never offline. */
  liveRoutes?: 'auto' | 'button';
}) {
  const { t } = useI18n();
  const g = t.airportGuide;
  const extra = card.transportTotal - card.transport.length;
  const mapsUrl = airportDirectionsUrl({
    code: card.code,
    name: card.name,
    city: card.city,
    centre: (city) => format(g.mapsCentre, { city }),
  });
  return (
    <View
      style={{ gap: 8, paddingVertical: 6 }}
      testID={`airport-card-${card.code}`}
      accessibilityLabel={card.role ? `${g.role[card.role]}: ${card.name}` : card.name}
    >
      {card.role ? (
        <View
          style={{
            alignSelf: 'flex-start',
            backgroundColor: colors.brandSoft,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 2,
          }}
        >
          <Text style={{ color: colors.brandText, fontWeight: '700', fontSize: 12 }}>
            {g.role[card.role]}
          </Text>
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        style={{ fontSize: 16, fontWeight: '700', color: colors.text }}
      >
        {`${card.name} (${card.code})`}
      </Text>
      {card.city ? <Text style={styles.muted}>{card.city}</Text> : null}
      {(showTransit ?? card.role === 'transit') ? (
        <TransitLineView transit={card.transit} officialUrl={card.officialUrl} offline={offline} />
      ) : null}
      {card.terminals ? (
        <View style={{ gap: 2 }}>
          <Text style={{ fontWeight: '600', color: colors.text }}>{g.terminals}</Text>
          <Text
            numberOfLines={compact ? 2 : undefined}
            style={{ color: colors.text, lineHeight: 20 }}
          >
            {card.terminals}
          </Text>
        </View>
      ) : null}
      {card.transport.length > 0 ? (
        <View>
          <Text style={{ fontWeight: '600', color: colors.text, marginBottom: 2 }}>{g.toCity}</Text>
          {card.transport.map((r, i) => (
            <TransportLine key={i} row={r} offline={offline} />
          ))}
        </View>
      ) : null}
      {liveRoutes && !offline && card.city ? (
        <LiveRoutesBlock
          code={card.code}
          auto={liveRoutes === 'auto'}
          direction={card.role === 'departure' ? 'from_city' : 'to_city'}
        />
      ) : null}
      {onMore ? (
        <Pressable
          accessibilityRole="link"
          onPress={onMore}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.brand, fontWeight: '600' }}>
            {g.more}
            {extra > 0 ? ` · ${format(g.moreOptions, { n: extra })}` : ''}
          </Text>
        </Pressable>
      ) : null}
      {mapsUrl ? <MapsButton url={mapsUrl} offline={offline} /> : null}
      {!compact && card.officialUrl ? (
        <ExtLink url={card.officialUrl} label={g.linkOfficial} offline={offline} />
      ) : null}
    </View>
  );
}
