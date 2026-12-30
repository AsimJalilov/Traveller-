import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import {
  ApiError,
  FARE_CALENDAR_DEFAULT_NIGHTS,
  FARE_CALENDAR_NIGHTS,
  errorMessageKey,
  fareListRows,
  shiftMonth,
  calendarAppPath,
  type FareCalendarCell,
  type FareCalendarResult,
} from '@/api-core';
import { useI18n } from '@/i18n';
import { format, plural } from '@/i18n-core';
import { SaveTripButton } from '@/save-trip';
import { useSession } from '@/session';
import { colors, radius, themed } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, VisaBadge, styles } from '@/ui';

type BandKey = 'cheapest' | 'cheap' | 'mid' | 'high' | 'none';

/** Never colour alone: each band also has an icon (cells, legend) and a word (legend, list). */
const BANDS: Record<
  BandKey,
  { bg: string; text: string; icon: 'star' | 'trending-down' | 'trending-up' | null }
> = themed(() => ({
  cheapest: { bg: colors.brand, text: colors.onFill, icon: 'star' },
  cheap: { bg: colors.brandSoft, text: colors.brand, icon: 'trending-down' },
  mid: { bg: colors.bg, text: colors.text, icon: null },
  high: { bg: colors.warnBg, text: colors.warnText, icon: 'trending-up' },
  none: { bg: colors.card, text: colors.muted, icon: null },
}));

const bandOf = (c: FareCalendarCell): BandKey =>
  c.fare && c.band ? (c.cheapest ? 'cheapest' : c.band) : 'none';

/**
 * Cheap-date calendar: one route, one month, cheapest round trip per departure day.
 * Signed-in only (guests see a one-line sign-in card and nothing is loaded).
 */
export default function CalendarScreen() {
  const params = useLocalSearchParams<{
    origin?: string;
    destination?: string;
    month?: string;
    nights?: string;
    /** Trip length asked by the link when it is not a chip (search results). */
    asked?: string;
  }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const c = t.calendar;
  const signedIn = session.me !== null;

  const [origin, setOrigin] = useState(
    (params.origin || session.me?.homeAirport || 'GYD').toUpperCase(),
  );
  const [originInput, setOriginInput] = useState(origin);
  const [month, setMonth] = useState<string | undefined>(params.month || undefined);
  const initialNights = Number(params.nights);
  const [nights, setNights] = useState(
    FARE_CALENDAR_NIGHTS.includes(initialNights) ? initialNights : FARE_CALENDAR_DEFAULT_NIGHTS,
  );
  const [data, setData] = useState<FareCalendarResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<'price' | 'date'>('price');
  const [selected, setSelected] = useState<FareCalendarCell | null>(null);
  const destination = params.destination ?? '';
  const asked = Number(params.asked);
  const nightsNote =
    Number.isInteger(asked) && asked > 0 && asked !== nights && String(nights) === params.nights
      ? format(c.nightsAdjusted, {
          requested: plural(locale, c.nightsCount, asked),
          shown: plural(locale, c.nightsCount, nights),
        })
      : null;

  const load = useCallback(async () => {
    if (!signedIn || !destination) return;
    setError(null);
    setData(null);
    try {
      setData(await session.more.fareCalendar({ origin, destination, month, nights }, locale));
    } catch (e) {
      if (e instanceof ApiError && e.status === 400)
        setError(e.fields?.includes('origin') ? c.originInvalid : c.invalidRoute);
      else if (errorMessageKey(e) === 'rateLimited') setError(c.rateLimited);
      else if (e instanceof ApiError && e.status !== 0) setError(c.error);
      else setError(t.mobile.common.networkError);
    }
  }, [signedIn, destination, origin, month, nights, locale, session.more, c, t]);

  useEffect(() => {
    void load();
  }, [load, session.me?.currency]);

  const shown = data?.month ?? month;
  const canPrev = !!data && data.month > data.minMonth;
  const canNext = !!data && data.month < data.maxMonth;
  const step = useCallback(
    (n: -1 | 1) => {
      if (!data) return;
      if ((n < 0 && !canPrev) || (n > 0 && !canNext)) return;
      setMonth(shiftMonth(data.month, n));
    },
    [data, canPrev, canNext],
  );
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Horizontal swipe on the grid changes the month.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -60) stepRef.current(1);
          else if (g.dx > 60) stepRef.current(-1);
        },
      }),
    [],
  );

  if (!signedIn)
    return (
      <View style={{ padding: 16 }}>
        <Stack.Screen options={{ title: c.title }} />
        <Card style={{ gap: 12 }}>
          <Text style={{ color: colors.text, fontWeight: '600', lineHeight: 22 }}>
            {c.signInPrompt}
          </Text>
          <Button
            label={c.signIn}
            kind="secondary"
            onPress={() =>
              router.push({
                pathname: '/sign-in',
                params: {
                  next: calendarAppPath({
                    origin: params.origin,
                    destination: params.destination,
                    month: params.month,
                    nights: params.nights,
                    asked: params.asked,
                  }),
                },
              })
            }
          />
        </Card>
      </View>
    );

  // No route (opened without a destination): say so and offer Search instead of a spinner.
  if (!destination)
    return (
      <View style={{ padding: 16 }}>
        <Stack.Screen options={{ title: c.title }} />
        <Card style={{ gap: 12 }}>
          <Text style={styles.muted}>{c.invalidRoute}</Text>
          <Button label={c.goSearch} onPress={() => router.push('/search')} />
        </Card>
      </View>
    );

  const header = (
    <View style={{ gap: 6 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {c.title}
      </Text>
      {data ? (
        <Text style={styles.muted}>
          {format(c.subtitle, {
            origin: data.origin,
            destination: `${data.countryName} (${data.destination})`,
            nights: data.nightsText,
          })}
        </Text>
      ) : null}
      {data?.visaType === 'visa_free' ? <VisaBadge type={data.visaType} /> : null}
      {data && session.config?.bestTimeEnabled ? (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.push({
              pathname: '/best-time',
              params: { to: data.destination, from: data.origin, nights: String(data.nights) },
            })
          }
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.brand, fontWeight: '700' }}>
            {t.bestTime.entry.calendar}
          </Text>
        </Pressable>
      ) : null}
      {nightsNote ? <Notice text={nightsNote} /> : null}
      {data && data.visaType !== 'visa_free' ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg }}>
          {data.visaType ? <VisaBadge type={data.visaType} /> : null}
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              data.slug
                ? router.push({ pathname: '/visa/[slug]', params: { slug: data.slug } })
                : router.push('/visa')
            }
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text
              style={{ color: colors.warnText, fontWeight: '600', textDecorationLine: 'underline' }}
            >
              {data.visaType ? t.trips.visaLine[data.visaType] : t.trips.visaUnknown}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const controls = (
    <Card style={{ gap: 14 }}>
      <View>
        <Text style={styles.label}>{c.origin}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={originInput}
            onChangeText={(v) => setOriginInput(v.toUpperCase())}
            style={[styles.input, { flex: 1 }]}
            autoCapitalize="characters"
            maxLength={3}
            accessibilityLabel={c.origin}
            onSubmitEditing={() => setOrigin(originInput)}
          />
          <Button label={c.originApply} kind="secondary" onPress={() => setOrigin(originInput)} />
        </View>
      </View>
      <View>
        <Text style={styles.label}>{c.nightsLabel}</Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={c.nightsLabel}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        >
          {FARE_CALENDAR_NIGHTS.map((n) => (
            <Chip
              key={n}
              radio
              label={plural(locale, c.nightsCount, n)}
              selected={nights === n}
              onPress={() => setNights(n)}
            />
          ))}
        </View>
      </View>
      {data ? <Text style={[styles.muted, { fontSize: 13 }]}>{data.currencyNote}</Text> : null}
    </Card>
  );

  const monthBar = (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconButton
          icon="chevron-back"
          label={c.prevMonth}
          disabled={!canPrev}
          onPress={() => step(-1)}
        />
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={{
            flex: 1,
            textAlign: 'center',
            fontSize: 18,
            fontWeight: '700',
            color: colors.text,
          }}
        >
          {data?.monthLabel ?? shown ?? ''}
        </Text>
        <IconButton
          icon="chevron-forward"
          label={c.nextMonth}
          disabled={!canNext}
          onPress={() => step(1)}
        />
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={c.view}
        style={{ flexDirection: 'row', gap: 8 }}
      >
        <Chip radio label={c.viewGrid} selected={view === 'grid'} onPress={() => setView('grid')} />
        <Chip radio label={c.viewList} selected={view === 'list'} onPress={() => setView('list')} />
      </View>
    </View>
  );

  let body;
  if (error) body = <ErrorState message={error} onRetry={() => void load()} />;
  else if (!data) body = <Loading />;
  else {
    const empty = data.pricedDays === 0;
    body = (
      <View style={{ gap: 12 }}>
        {view === 'grid' ? (
          <View {...swipe.panHandlers}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {data.weekdays.map((w) => (
                <Text
                  key={w.long}
                  accessibilityLabel={w.long}
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    color: colors.muted,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {w.short}
                </Text>
              ))}
            </View>
            {data.weeks.map((row) => (
              <View key={row[0]?.date} style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
                {row.map((cell) => (
                  <DayCell key={cell.date} cell={cell} onPress={() => setSelected(cell)} />
                ))}
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={c.sortBy}
              style={{ flexDirection: 'row', gap: 8 }}
            >
              <Chip
                radio
                label={c.sortPrice}
                selected={sort === 'price'}
                onPress={() => setSort('price')}
              />
              <Chip
                radio
                label={c.sortDate}
                selected={sort === 'date'}
                onPress={() => setSort('date')}
              />
            </View>
            {empty ? (
              <Text style={styles.muted}>{c.listEmpty}</Text>
            ) : (
              <Card style={{ padding: 0 }}>
                {fareListRows(data.weeks, sort).map((cell, i) => (
                  <Pressable
                    key={cell.date}
                    accessibilityRole="button"
                    accessibilityLabel={cell.label}
                    onPress={() => setSelected(cell)}
                    style={[
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        minHeight: 56,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                      },
                      i > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ color: colors.text, fontWeight: '500' }}>
                        {cell.fare?.rangeText}
                      </Text>
                      <BandPill cell={cell} />
                      {cell.holiday ? (
                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                          {`✦ ${cell.holiday.name}`}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>
                      {cell.fare?.priceText}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.muted}
                      accessibilityElementsHidden
                    />
                  </Pressable>
                ))}
              </Card>
            )}
          </View>
        )}
        {empty ? (
          <Card style={{ gap: 12 }}>
            <Text style={styles.muted}>{c.empty}</Text>
            {canNext ? (
              <Button label={c.nextMonth} kind="secondary" onPress={() => step(1)} />
            ) : null}
          </Card>
        ) : null}
        <Legend holidays={data.weeks.some((w) => w.some((x) => !!x.holiday))} />
        {data.isMock ? <Notice text={c.mockNotice} /> : null}
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: c.title }} />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        {header}
        {controls}
        {monthBar}
        {body}
      </ScrollView>
      {data && selected?.fare ? (
        <DaySheet
          cell={selected}
          data={data}
          onClose={() => setSelected(null)}
          onAlert={() => {
            const fare = selected.fare;
            if (!fare) return;
            setSelected(null);
            router.push({
              pathname: '/alerts/new',
              params: {
                origin: data.origin,
                destination: data.countryCode,
                depart: selected.date,
                nights: String(data.nights),
                max: String(Math.ceil(fare.priceCents / 100)),
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

function IconButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Ionicons name={icon} size={20} color={colors.brand} />
    </Pressable>
  );
}

/** Holiday marker ring (sun-400); always with the icon + name, never the ring alone. */
const HOLIDAY_RING = '#ffb547';

function DayCell({ cell, onPress }: { cell: FareCalendarCell; onPress: () => void }) {
  if (!cell.inMonth)
    return (
      <View
        style={{ flex: 1, minHeight: 56 }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    );
  const b = BANDS[bandOf(cell)];
  const active = !!cell.fare;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cell.label}
      accessibilityState={{ disabled: !active }}
      disabled={!active}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 56,
        borderRadius: 10,
        paddingHorizontal: 4,
        paddingVertical: 6,
        justifyContent: 'space-between',
        backgroundColor: b.bg,
        borderWidth: cell.cheapest || cell.holiday ? 2 : StyleSheet.hairlineWidth,
        borderColor: cell.holiday ? HOLIDAY_RING : cell.cheapest ? colors.text : colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: b.text, fontSize: 11 }}>{cell.day}</Text>
        {b.icon ? <Ionicons name={b.icon} size={11} color={b.text} /> : null}
      </View>
      {cell.holiday ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Ionicons name="sparkles" size={9} color={b.text} />
          <Text
            style={{ color: b.text, fontSize: 9, fontWeight: '600', flex: 1 }}
            numberOfLines={1}
          >
            {cell.holiday.short}
          </Text>
        </View>
      ) : null}
      <Text
        style={{
          color: b.text,
          fontSize: 13,
          fontWeight: active ? (cell.cheapest ? '800' : '600') : '400',
        }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {cell.fare ? cell.fare.compactText : '—'}
      </Text>
    </Pressable>
  );
}

function BandPill({ cell }: { cell: FareCalendarCell }) {
  const b = BANDS[bandOf(cell)];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        alignItems: 'center',
        gap: 4,
        backgroundColor: b.bg,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}
    >
      {b.icon ? <Ionicons name={b.icon} size={12} color={b.text} /> : null}
      <Text style={{ color: b.text, fontSize: 12, fontWeight: '600' }}>{cell.bandText}</Text>
    </View>
  );
}

function Legend({ holidays = false }: { holidays?: boolean }) {
  const { t } = useI18n();
  const keys: BandKey[] = ['cheapest', 'cheap', 'mid', 'high', 'none'];
  return (
    <View
      accessibilityLabel={t.calendar.legendTitle}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}
    >
      {keys.map((k) => {
        const b = BANDS[k];
        return (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: b.bg,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border,
              }}
            >
              {b.icon ? (
                <Ionicons name={b.icon} size={12} color={b.text} />
              ) : k === 'none' ? (
                <Text style={{ color: b.text }}>{'—'}</Text>
              ) : null}
            </View>
            <Text style={{ color: colors.text }}>{t.calendar.legend[k]}</Text>
          </View>
        );
      })}
      {holidays ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: HOLIDAY_RING,
            }}
          >
            <Ionicons name="sparkles" size={12} color={colors.text} />
          </View>
          <Text style={{ color: colors.text }}>{t.holidays.calendarMarkerLegend}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Bottom sheet: dates, nights, price "from", airline line and the three actions. */
function DaySheet({
  cell,
  data,
  onClose,
  onAlert,
}: {
  cell: FareCalendarCell;
  data: FareCalendarResult;
  onClose: () => void;
  onAlert: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const c = t.calendar;
  const fare = cell.fare;
  if (!fare) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={c.close}
        onPress={onClose}
        style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' }}
      />
      <View
        accessibilityViewIsModal
        style={{
          backgroundColor: colors.card,
          borderTopLeftRadius: radius + 8,
          borderTopRightRadius: radius + 8,
          padding: 20,
          paddingBottom: 32,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              accessibilityRole="header"
              style={{ fontSize: 18, fontWeight: '700', color: colors.text }}
            >
              {fare.rangeText}
            </Text>
            <Text style={styles.muted}>{data.nightsText}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.close}
            onPress={onClose}
            hitSlop={8}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={22} color={colors.muted} />
          </Pressable>
        </View>
        {cell.holiday ? (
          <View
            style={{
              borderWidth: 2,
              borderColor: HOLIDAY_RING,
              borderRadius: 12,
              padding: 10,
              gap: 4,
            }}
          >
            <Text style={{ color: colors.text, fontWeight: '600' }}>{cell.holiday.line}</Text>
            <Pressable
              accessibilityRole="link"
              hitSlop={10}
              onPress={() => {
                const id = cell.holiday?.id;
                onClose();
                if (id) router.push({ pathname: '/holidays/[id]', params: { id } });
              }}
            >
              <Text style={{ color: colors.brand, fontWeight: '600' }}>
                {t.holidays.calendarDayLink}
              </Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>{fare.fromText}</Text>
        <Text style={styles.muted}>{fare.detailText}</Text>
        <Button label={c.createAlert} onPress={onAlert} />
        <SaveTripButton
          label={c.addTrip}
          trip={{
            destinationCode: data.countryCode,
            startDate: cell.date,
            endDate: fare.returnDate,
            travelers: 1,
            style: 'budget',
            originAirport: data.origin,
            flightUrl: fare.flightUrl,
            savedPriceCents: fare.priceCents,
            savedCurrency: data.currency,
          }}
        />
        <Button
          label={c.searchFlight}
          kind="secondary"
          onPress={() => void Linking.openURL(fare.flightUrl)}
        />
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          {`${t.search.results.sponsored} · ${t.mobile.search.openPartner}`}
        </Text>
      </View>
    </Modal>
  );
}
