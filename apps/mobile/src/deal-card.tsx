import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Alert } from './api-core';
import { useI18n } from './i18n';
import { countryName, format, formatDayMonth, formatMoney, plural } from './i18n-core';
import { visaColors } from './theme';
import { BuyAdviceBadge } from './buy-advice';

/** Dark backdrops picked per destination, so cards stay apart in a list. */
const PLANE = '✈️';
const BACKDROPS = ['#13315c', '#145c55', '#45216e', '#6b2f1d', '#2c4157'];

function backdrop(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BACKDROPS[h % BACKDROPS.length] ?? '#13315c';
}

export function flagEmoji(code: string): string {
  return /^[A-Z]{2}$/.test(code)
    ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
    : '✈️';
}

/** Price-alert card: route, ±% vs the usual price, cheapest day, visa type, price. */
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
  const status = !a.active
    ? t.alerts.list.paused
    : reached
      ? t.alerts.list.reached
      : t.alerts.list.active;
  const nights = plural(locale, t.alerts.form.nightsCount, a.nights);
  const advice = a.buyAdvice ?? null;
  const adviceLabel = advice ? t.buyAdvice.state[advice.state] : '';
  const adviceReason = advice?.display.reasons[0] ?? '';

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={format(deal.aria, {
        route: format(t.alerts.list.route, { origin: a.origin, destination: dest }),
        price,
        trend: trendText,
        visa: visa ? t.visaType[visa] : '',
        advice: advice
          ? `${adviceLabel}: ${adviceReason.replace(/\.$/, '')}${a.active ? '' : ` · ${t.buyAdvice.paused}`}`
          : '',
      })}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        { backgroundColor: backdrop(a.destination), opacity: a.active ? 1 : 0.7 },
        pressed && { transform: [{ scale: 0.99 }] },
      ]}
    >
      <Text style={s.bigFlag} importantForAccessibility="no" accessibilityElementsHidden>
        {a.countryCode ? flagEmoji(a.countryCode) : '✈️'}
      </Text>
      <View style={[s.notch, { left: -10 }]} />
      <View style={[s.notch, { right: -10 }]} />

      <View style={s.row}>
        <View style={[s.row, { gap: 10, flexShrink: 1 }]}>
          <View style={s.iconTile}>
            <Text style={{ fontSize: 18 }}>{PLANE}</Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={s.strong} numberOfLines={1}>
              {status}
            </Text>
            <Text style={s.soft} numberOfLines={1}>
              {format(deal.target, { amount: money(a.maxPriceCents) })}
            </Text>
          </View>
        </View>
        <View style={[s.row, { gap: 8 }]}>
          {trend && trend.direction !== 'flat' ? (
            <View style={s.trendPill}>
              <Text
                style={[s.trendText, { color: trend.direction === 'down' ? '#047857' : '#be123c' }]}
              >
                {trend.percent > 0 ? `+${trend.percent}%` : `−${Math.abs(trend.percent)}%`}
              </Text>
            </View>
          ) : null}
          <View style={s.bell}>
            <Text style={{ fontSize: 17 }}>{a.active ? '🔔' : '⏸️'}</Text>
          </View>
        </View>
      </View>

      <View style={[s.row, { marginTop: 22 }]}>
        <View>
          <Text style={s.code}>{a.origin}</Text>
        </View>
        <View style={s.line}>
          <View style={s.dotFull} />
          <View style={s.dash} />
          <View style={s.plane}>
            <Text style={{ fontSize: 15 }}>{PLANE}</Text>
          </View>
          <View style={s.dash} />
          <View style={s.dotRing} />
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.code}>
            {a.countryCode ? `${flagEmoji(a.countryCode)} ` : ''}
            {a.destination}
          </Text>
          <Text style={s.soft} numberOfLines={1}>
            {dest}
          </Text>
        </View>
      </View>

      <View style={[s.row, { marginTop: 18, alignItems: 'flex-end' }]}>
        <View style={{ gap: 6, flexShrink: 1 }}>
          {a.cheapestDepartDate ? (
            <Text style={s.strong} accessibilityLabel={deal.cheapest}>
              {`📅 ${formatDayMonth(locale, a.cheapestDepartDate)}`}
            </Text>
          ) : null}
          <Text style={s.mid}>{`⇄ ${format(deal.roundTrip, { nights })}`}</Text>
          {visa ? (
            <View style={[s.visa, { backgroundColor: visaColors[visa].bg }]}>
              <Text style={[s.visaText, { color: visaColors[visa].text }]}>{t.visaType[visa]}</Text>
            </View>
          ) : null}
          {advice ? (
            <View style={{ gap: 4, marginTop: 2 }}>
              <View
                style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}
              >
                <BuyAdviceBadge state={advice.state} label={adviceLabel} chip />
                {!a.active ? <Text style={s.soft}>{`· ${t.buyAdvice.paused}`}</Text> : null}
              </View>
              <Text style={s.mid} numberOfLines={2}>
                {adviceReason}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <View style={[s.price, { backgroundColor: reached ? '#6ee7b7' : '#fcd34d' }]}>
            <Text style={s.priceText}>{a.lastPriceCents !== null ? `≈ ${price}` : price}</Text>
          </View>
          {trend ? (
            <Text style={s.soft}>
              {format(deal.usually, { amount: money(trend.typicalCents) })}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 26, padding: 18, overflow: 'hidden' },
  bigFlag: { position: 'absolute', right: -18, top: -24, fontSize: 130, opacity: 0.18 },
  notch: {
    position: 'absolute',
    top: '58%',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#f5f7fb',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  strong: { color: '#fff', fontWeight: '700', fontSize: 15 },
  soft: { color: 'rgba(255,255,255,0.78)', fontSize: 13, fontWeight: '400' },
  mid: { color: 'rgba(255,255,255,0.88)', fontSize: 14 },
  trendPill: {
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  trendText: { fontWeight: '800', fontSize: 14 },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  code: { color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  line: { flex: 1, flexDirection: 'row', alignItems: 'center', marginHorizontal: 10 },
  dotFull: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#fff' },
  dotRing: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#fff' },
  dash: {
    flex: 1,
    borderTopWidth: 2,
    borderStyle: 'dotted',
    borderColor: 'rgba(255,255,255,0.7)',
  },
  plane: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visa: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  visaText: { fontSize: 12, fontWeight: '700' },
  price: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  priceText: { color: '#0f172a', fontSize: 22, fontWeight: '800' },
});
