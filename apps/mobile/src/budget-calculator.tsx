import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, TextInput, View } from 'react-native';
import { Text } from './themed-text';
import {
  ApiError,
  TRAVEL_STYLES,
  isValidDailyInput,
  type TravelStyle,
  type TripEstimate,
  type VisaType,
} from './api-core';
import { DateField } from './date-field';
import { useI18n } from './i18n';
import { format, isoDayFromToday } from './i18n-core';
import { SaveTripButton } from './save-trip';
import { useSession } from './session';
import { colors } from './theme';
import { Button, Card, Chip, Notice, Stepper, VisaBadge, styles } from './ui';

const MAX_DAYS = 30;
const MAX_TRAVELERS = 9;
const DEBOUNCE_MS = 400;
const HOTEL_HINT: Record<TravelStyle, 'hintBudget' | 'hintStandard' | 'hintComfort'> = {
  budget: 'hintBudget',
  standard: 'hintStandard',
  comfort: 'hintComfort',
};
const STYLE_KEY: Record<TravelStyle, 'styleBudget' | 'styleStandard' | 'styleComfort'> = {
  budget: 'styleBudget',
  standard: 'styleStandard',
  comfort: 'styleComfort',
};

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

type Status = 'loading' | 'ok' | 'error' | 'rateLimited';

/**
 * Budget calculator on the country screen. Amounts, dates and labels come preformatted from
 * the API. Without a country guide the daily line is "no data" unless the traveller types
 * their own daily cost.
 */
export function BudgetCalculator({
  slug,
  countryCode,
  visaType,
  hasChecklist,
  hasGuide,
  bare = false,
}: {
  /** Inside a disclosure row that already shows the title (country screen). */
  bare?: boolean;
  slug: string;
  /** For "Save as trip" (Səfərlərim); without it the button is not shown. */
  countryCode?: string;
  visaType: VisaType | null;
  hasChecklist: boolean;
  hasGuide: boolean;
}) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const c = t.calculator;
  const today = isoDayFromToday(0);
  const [startDate, setStartDate] = useState(() => isoDayFromToday(30));
  const [days, setDays] = useState(5);
  const [travelers, setTravelers] = useState(1);
  const [style, setStyle] = useState<TravelStyle>('budget');
  const [daily, setDaily] = useState('');
  const [result, setResult] = useState<TripEstimate | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [retry, setRetry] = useState(0);
  const request = useRef(0);
  const first = useRef(true);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && startDate >= today;
  const dailyError = daily.trim() !== '' && !isValidDailyInput(daily);
  const dailyParam = hasGuide || dailyError ? '' : daily.trim();
  const valid = validDate && !dailyError;

  useEffect(() => {
    if (!valid) return;
    const id = ++request.current;
    setStatus('loading');
    const timer = setTimeout(
      async () => {
        first.current = false;
        try {
          const r = await session.more.estimate(
            slug,
            { days, travelers, style, startDate, dailyCustom: dailyParam },
            locale,
            session.passport,
          );
          if (id !== request.current) return;
          setResult(r);
          setStatus('ok');
        } catch (e) {
          if (id !== request.current) return;
          setStatus(e instanceof ApiError && e.code === 'rate_limited' ? 'rateLimited' : 'error');
        }
      },
      first.current ? 0 : DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [
    session.more,
    session.passport,
    session.me?.currency,
    session.me?.homeAirport,
    slug,
    locale,
    days,
    travelers,
    style,
    startDate,
    dailyParam,
    valid,
    retry,
  ]);

  // Factors come from the server (STYLE_FACTORS), so they are configured in one place.
  const factor = result?.factors[style];
  const visaFree = visaType === 'visa_free';
  const loading = status === 'loading';
  const failed = status === 'error' || status === 'rateLimited';
  // Numbers on screen belong to earlier inputs: recalculating, failed, or invalid input.
  const stale = status !== 'ok' || !valid;
  const d = result?.display;

  const row = (
    icon: 'airplane-outline' | 'bed-outline' | 'wallet-outline' | 'document-text-outline',
    label: string,
    amount: string | null,
    missing: string,
    sub?: { text: string; a11y: string },
  ) => (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 }}>
      <Ionicons name={icon} size={18} color={colors.brand} accessibilityElementsHidden />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontWeight: '500' }}>{label}</Text>
        {sub?.text ? (
          <Text
            style={[styles.muted, { fontSize: 13 }]}
            numberOfLines={2}
            accessibilityLabel={sub.a11y}
          >
            {sub.text}
          </Text>
        ) : null}
      </View>
      <Text
        style={{
          color: amount ? colors.text : colors.muted,
          fontWeight: amount ? '600' : '400',
          fontVariant: ['tabular-nums'],
        }}
      >
        {amount ?? missing}
      </Text>
    </View>
  );

  const Wrap = bare ? View : Card;
  return (
    <Wrap style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {bare ? null : (
          <Text
            accessibilityRole="header"
            style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
          >
            {c.title}
          </Text>
        )}
        <View style={[styles.badge, { backgroundColor: colors.warnBg }]}>
          <Text style={[styles.badgeText, { color: colors.warnText }]}>{c.estimateBadge}</Text>
        </View>
      </View>

      {!visaFree ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg }}>
          {visaType ? <VisaBadge type={visaType} /> : null}
          <Text style={{ color: colors.warnText, lineHeight: 20 }}>
            {visaType ? format(c.visaWarning, { type: t.visaType[visaType] }) : c.visaUnknown}
          </Text>
          <Text style={{ color: colors.warnText, fontWeight: '600' }}>{c.visaFeeNotIncluded}</Text>
          <Button
            label={c.visaHelper}
            kind="secondary"
            onPress={() =>
              hasChecklist
                ? router.push({ pathname: '/visa/[slug]', params: { slug } })
                : router.push('/visa')
            }
          />
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <DateField
          label={c.startDate}
          value={startDate}
          onChange={setStartDate}
          hint="YYYY-MM-DD"
        />
        {!validDate ? (
          <Text style={{ color: colors.danger }}>{c.errorPastDate}</Text>
        ) : d && !stale ? (
          <Text style={styles.muted}>{d.range}</Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stepper
          label={c.days}
          value={days}
          min={1}
          max={MAX_DAYS}
          onChange={setDays}
          decreaseLabel={format(c.decrease, { label: c.days })}
          increaseLabel={format(c.increase, { label: c.days })}
        />
        <Stepper
          label={c.travelers}
          value={travelers}
          min={1}
          max={MAX_TRAVELERS}
          onChange={setTravelers}
          decreaseLabel={format(c.decrease, { label: c.travelers })}
          increaseLabel={format(c.increase, { label: c.travelers })}
        />
      </View>

      <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={c.style}>
        <Text style={styles.label}>{c.style}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TRAVEL_STYLES.map((s) => (
            <Chip
              key={s}
              radio
              label={c[STYLE_KEY[s]]}
              selected={s === style}
              onPress={() => setStyle(s)}
            />
          ))}
        </View>
        {factor !== undefined ? (
          <Text style={styles.muted}>
            {format(c.styleHint, { factor, hotel: c[HOTEL_HINT[style]] })}
          </Text>
        ) : null}
      </View>

      {!hasGuide ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>
            {format(c.dailyCustom, { currency: result?.currency ?? session.me?.currency ?? 'AZN' })}
          </Text>
          <TextInput
            value={daily}
            onChangeText={setDaily}
            keyboardType="decimal-pad"
            style={styles.input}
            maxLength={9}
            accessibilityLabel={format(c.dailyCustom, {
              currency: result?.currency ?? session.me?.currency ?? 'AZN',
            })}
            accessibilityHint={c.dailyCustomHint}
          />
          <Text style={dailyError ? { color: colors.danger } : styles.muted}>
            {dailyError ? c.errorDaily : c.dailyCustomHint}
          </Text>
        </View>
      ) : null}

      <View
        accessibilityLiveRegion="polite"
        style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.brandSoft }}
      >
        {failed ? (
          <View style={{ gap: 8, marginBottom: 6 }}>
            <Notice
              text={status === 'rateLimited' ? t.weekend.rateLimited : c.error}
              tone="error"
            />
            <Button
              label={t.weekend.retry}
              kind="secondary"
              onPress={() => setRetry((n) => n + 1)}
            />
            {result ? <Text style={{ color: colors.text }}>{c.previousValues}</Text> : null}
          </View>
        ) : null}
        {result && d ? (
          <View style={{ gap: 4, opacity: stale ? 0.6 : 1 }}>
            <Text style={styles.muted}>{d.totalLabel}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>{d.total}</Text>
              {loading ? <ActivityIndicator color={colors.brand} /> : null}
            </View>
            <Text style={styles.muted}>{d.perPerson}</Text>
            <View style={{ marginTop: 6 }}>
              {row('airplane-outline', d.flightLabel, d.flight, c.noPriceYet)}
              {row('bed-outline', d.hotelLabel, d.hotel, c.noPriceYet, {
                text: d.hotelDetail,
                a11y: d.hotelDetailA11y,
              })}
              {row('wallet-outline', d.dailyLabel, d.daily, c.dailyNoData)}
              {!visaFree ? row('document-text-outline', c.visaFeeNotIncluded, null, '—') : null}
            </View>
          </View>
        ) : loading ? (
          <ActivityIndicator color={colors.brand} accessibilityLabel={c.calculating} />
        ) : null}
        {result && result.failed.length === 2 && !failed ? (
          <View style={{ gap: 8 }}>
            <Notice text={c.error} tone="error" />
            <Button
              label={t.weekend.retry}
              kind="secondary"
              onPress={() => setRetry((n) => n + 1)}
            />
          </View>
        ) : null}
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>{c.disclaimer}</Text>
        {result?.isMock ? (
          <Text style={{ color: colors.muted, fontSize: 12 }}>{t.search.results.mockNotice}</Text>
        ) : null}
      </View>

      {result ? (
        <View style={{ gap: 10 }}>
          <Button
            label={c.search}
            onPress={() =>
              router.push({
                pathname: '/search',
                params: {
                  origin: result.origin,
                  departDate: result.startDate,
                  returnDate:
                    result.endDate > result.startDate
                      ? result.endDate
                      : addDaysIso(result.startDate, 1),
                  travelers: String(result.travelers),
                },
              })
            }
          />
          {/* One filled action; partner links are plain text buttons side by side. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {result.flight ? (
              <Button
                label={t.weekend.flight}
                kind="plain"
                onPress={() => void Linking.openURL(result.flight?.href ?? '')}
              />
            ) : null}
            {result.hotel ? (
              <Button
                label={t.weekend.hotel}
                kind="plain"
                onPress={() => void Linking.openURL(result.hotel?.href ?? '')}
              />
            ) : null}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {`${t.search.results.sponsored} · ${t.mobile.search.openPartner}`}
          </Text>
          {countryCode && !stale ? (
            session.me ? (
              <SaveTripButton
                label={c.saveTrip}
                trip={{
                  destinationCode: countryCode,
                  startDate: result.startDate,
                  endDate: result.endDate,
                  travelers: result.travelers,
                  style: result.style,
                  originAirport: result.origin,
                  flightUrl: result.flight?.href ?? null,
                  hotelUrl: result.hotel?.href ?? null,
                  savedPriceCents: result.flight?.totalCents ?? null,
                  savedHotelCents: result.hotel?.totalCents ?? null,
                  savedCurrency: result.currency,
                }}
              />
            ) : (
              <Button
                label={c.signInToSave}
                kind="secondary"
                onPress={() => router.push('/sign-in')}
              />
            )
          ) : null}
        </View>
      ) : null}
    </Wrap>
  );
}
