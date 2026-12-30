import { Pressable, View } from 'react-native';
import { Text } from './themed-text';
import { AppIcon } from './app-icon';
import type { Alert } from './api-core';
import { useI18n } from './i18n';
import { countryName, format, formatDayMonth, formatMoney, plural } from './i18n-core';
import { colors, semantic, textStyle, themed } from './theme';
import { BuyAdviceBadge } from './buy-advice';

export function flagEmoji(code: string): string {
  return /^[A-Z]{2}$/.test(code)
    ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
    : '✈️';
}

/** Rise red with "+", drop green with "−" (the owner's alert styling); text, never colour alone. */
const MOVE = themed(() => ({
  down: colors.success,
  up: colors.dangerText,
  flat: semantic.secondaryLabel,
}));

/** Change vs the usual price: "−45 ₼ · −24%" with an arrow. */
export function PriceMove({ alert: a }: { alert: Alert }) {
  const { locale } = useI18n();
  const trend = a.trend ?? null;
  if (!trend || a.lastPriceCents === null || trend.direction === 'flat') return null;
  const diff = a.lastPriceCents - trend.typicalCents;
  const amount =
    diff === 0
      ? formatMoney(locale, 0, a.currency)
      : `${diff > 0 ? '+' : '−'}${formatMoney(locale, Math.abs(diff), a.currency)}`;
  const percent =
    trend.percent > 0
      ? `+${trend.percent}%`
      : trend.percent < 0
        ? `−${Math.abs(trend.percent)}%`
        : '0%';
  const color = MOVE[trend.direction];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <AppIcon
        sf={
          trend.direction === 'down'
            ? 'arrow.down.right'
            : trend.direction === 'up'
              ? 'arrow.up.right'
              : 'minus'
        }
        ion={
          trend.direction === 'down'
            ? 'trending-down'
            : trend.direction === 'up'
              ? 'trending-up'
              : 'remove'
        }
        size={14}
        color={color}
      />
      <Text
        style={[textStyle.footnote, { color, fontWeight: '600' }]}
      >{`${amount} · ${percent}`}</Text>
    </View>
  );
}

/** Price alert as a plain list row: flag, route, facts, price and its change on the right. */
export function DealCard({ alert: a, onPress }: { alert: Alert; onPress: () => void }) {
  const { t, locale } = useI18n();
  const deal = t.alerts.deal;
  const money = (c: number) => formatMoney(locale, c, a.currency);
  const reached = a.lastPriceCents !== null && a.lastPriceCents <= a.maxPriceCents;
  const dest =
    a.destinationName ?? (a.countryCode ? countryName(locale, a.countryCode) : a.destination);
  const trend = a.trend ?? null;
  const trendText = !trend
    ? ''
    : trend.direction === 'down'
      ? format(deal.below, { percent: Math.abs(trend.percent) })
      : trend.direction === 'up'
        ? format(deal.above, { percent: trend.percent })
        : deal.same;
  const price = a.lastPriceCents !== null ? money(a.lastPriceCents) : t.alerts.list.noPrice;
  const visa = a.visaType ?? null;
  // Status only when it is not the normal "watching" state.
  const status = !a.active ? t.alerts.list.paused : reached ? t.alerts.list.reached : null;
  const nights = plural(locale, t.alerts.form.nightsCount, a.nights);
  const advice = a.buyAdvice ?? null;
  const adviceLabel = advice ? t.buyAdvice.state[advice.state] : '';
  const adviceReason = advice?.display.reasons[0] ?? '';
  const route = format(t.alerts.list.route, { origin: a.origin, destination: dest });
  const facts = [
    a.cheapestDepartDate ? formatDayMonth(locale, a.cheapestDepartDate) : null,
    format(deal.roundTrip, { nights }),
    visa ? t.visaType[visa] : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={format(deal.aria, {
        route,
        price,
        trend: trendText,
        visa: visa ? t.visaType[visa] : '',
        advice: advice
          ? `${adviceLabel}: ${adviceReason.replace(/\.$/, '')}${a.active ? '' : ` · ${t.buyAdvice.paused}`}`
          : '',
      })}
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, padding: 12 },
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      <Text style={{ fontSize: 28 }} importantForAccessibility="no" accessibilityElementsHidden>
        {a.countryCode ? flagEmoji(a.countryCode) : '✈️'}
      </Text>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[textStyle.headline, { color: semantic.label, flex: 1 }]} numberOfLines={2}>
            {route}
          </Text>
          <Text style={[textStyle.headline, { color: semantic.label }]}>{price}</Text>
        </View>
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>{facts}</Text>
        {trend && a.lastPriceCents !== null ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <PriceMove alert={a} />
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
              {format(deal.usually, { amount: money(trend.typicalCents) })}
            </Text>
          </View>
        ) : null}
        {status ? (
          <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, fontWeight: '600' }]}>
            {`${status} · ${format(deal.target, { amount: money(a.maxPriceCents) })}`}
          </Text>
        ) : null}
        {advice ? (
          <View style={{ gap: 2, marginTop: 2 }}>
            <BuyAdviceBadge state={advice.state} label={adviceLabel} />
            <Text
              style={[textStyle.footnote, { color: semantic.secondaryLabel }]}
              numberOfLines={2}
            >
              {adviceReason}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={{ fontSize: 20, color: semantic.secondaryLabel }} accessibilityElementsHidden>
        {'›'}
      </Text>
    </Pressable>
  );
}
