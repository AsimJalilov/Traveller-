import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { Text } from './themed-text';
import type { WeekendTrip } from './api-core';
import { useI18n } from './i18n';
import { format, formatMoney, formatWeekdayDayMonth, plural } from './i18n-core';
import { useSaveTrip } from './save-trip';
import { colors } from './theme';
import { Button, Card, MoreButton, VisaBadge, styles } from './ui';

/** Flight + hotel trip card (weekend trips; the search tab can adopt it later). */
export function TripOptionCard({
  trip,
  currency,
  origin,
  visaNote,
}: {
  trip: WeekendTrip;
  currency: string;
  /** Departure airport, saved with the trip ("Save trip"). */
  origin?: string;
  /** Holiday deals: visa note / warning under the badge. */
  visaNote?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const r = t.search.results;
  const money = (c: number) => formatMoney(locale, c, currency);
  const saver = useSaveTrip({
    destinationCode: trip.destinationCode,
    startDate: trip.departDate,
    endDate: trip.returnDate,
    travelers: 1,
    style: 'budget',
    originAirport: origin,
    flightUrl: trip.flightUrl,
    hotelUrl: trip.hotelUrl,
    savedPriceCents: trip.flightTotalCents,
    savedHotelCents: trip.hotelTotalCents,
    savedCurrency: currency,
  });
  const line = (icon: 'airplane-outline' | 'bed-outline', label: string, amount: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Ionicons name={icon} size={18} color={colors.brand} accessibilityElementsHidden />
      <Text style={[styles.muted, { flex: 1 }]}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{money(amount)}</Text>
    </View>
  );
  return (
    <Card style={{ gap: 10, flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Text style={{ fontSize: 28 }} accessibilityElementsHidden importantForAccessibility="no">
          {trip.flag}
        </Text>
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            accessibilityRole="header"
            style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
          >
            {trip.name}
          </Text>
          <VisaBadge type={trip.visaType} />
          {visaNote}
          <Text style={styles.muted}>
            {`${formatWeekdayDayMonth(locale, trip.departDate)} → ${formatWeekdayDayMonth(locale, trip.returnDate)}`}
          </Text>
        </View>
      </View>
      <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>
        {format(t.weekend.totalFrom, { amount: money(trip.totalCents) })}
      </Text>
      <View style={{ gap: 6 }}>
        {line(
          'airplane-outline',
          `${r.flight} · ${trip.transfers === 0 ? r.direct : plural(locale, r.transfers, trip.transfers)}`,
          trip.flightTotalCents,
        )}
        {line(
          'bed-outline',
          `${r.hotel} · ${plural(locale, r.nights, trip.nights)}`,
          trip.hotelTotalCents,
        )}
      </View>
      {/* One action; the hotel link and "Save trip" sit in the "…" sheet. */}
      <View style={{ marginTop: 'auto', gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Button label={t.weekend.flight} onPress={() => void Linking.openURL(trip.flightUrl)} />
          </View>
          <MoreButton
            label={format(t.common.moreActionsFor, { name: trip.name })}
            actions={[
              { label: t.weekend.hotel, onPress: () => void Linking.openURL(trip.hotelUrl) },
              {
                label: saver.signedIn ? t.weekend.saveTrip : t.trips.signInToSave,
                onPress: () => void saver.save(),
              },
            ]}
          />
        </View>
        {saver.busy ? <ActivityIndicator color={colors.brand} /> : null}
        {saver.notice}
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          {`${r.sponsored} · ${t.mobile.search.openPartner}`}
        </Text>
      </View>
    </Card>
  );
}
