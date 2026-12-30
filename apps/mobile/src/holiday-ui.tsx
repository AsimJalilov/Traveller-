import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text } from './themed-text';
import {
  ApiError,
  HOLIDAY_KINDS,
  type HolidayKind,
  type HolidayPeriod,
  type HolidayReminderSettings,
  type HolidayTripsResult,
  type HolidayVisaFilter,
} from './api-core';
import { useI18n } from './i18n';
import { format, formatDayRange, formatWeekdayDayMonth, plural, type Messages } from './i18n-core';
import { useSession } from './session';
import { colors, themed } from './theme';
import { TripOptionCard } from './trip-card';
import { Button, Card, Chip, Notice, Toggle, styles } from './ui';

type Th = Messages['holidays'];
type DayType = HolidayPeriod['days'][number]['type'];

const DAY_STYLE: Record<DayType, { bg: string; text: string; border: string }> = themed(() => ({
  holiday: { bg: colors.brand, text: colors.onFill, border: colors.brand },
  transferred: { bg: colors.brandSoft, text: colors.brandText, border: colors.brandSoft },
  weekend: { bg: colors.bg, text: colors.text, border: colors.border },
}));
const DAY_ICON: Record<DayType, 'sparkles' | 'swap-horizontal' | 'bed-outline'> = {
  holiday: 'sparkles',
  transferred: 'swap-horizontal',
  weekend: 'bed-outline',
};

export const dayWord = (t: Th, type: DayType) =>
  type === 'holiday' ? t.dayHoliday : type === 'transferred' ? t.dayTransferred : t.dayWeekend;

/** "20–24 mart · 5 istirahət günü · 82 gün qalıb". */
export function periodLine(t: Th, locale: Parameters<typeof plural>[0], p: HolidayPeriod) {
  return [
    formatDayRange(locale, p.restStart, p.restEnd),
    plural(locale, t.restDays, p.spanDays),
    p.dealStatus === 'ongoing' ? t.ongoingNow : plural(locale, t.daysLeft, p.daysUntil),
  ].join(' · ');
}

/** One cell per rest day, icon + word (never colour only), sideways scroll inside the card. */
export function HolidayDayStrip({ period }: { period: HolidayPeriod }) {
  const { t, locale } = useI18n();
  const h = t.holidays;
  const weekday: readonly string[] = t.reminders.dayShort;
  return (
    <View style={{ gap: 8 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
        accessibilityLabel={format(h.stripLabel, {
          range: formatDayRange(locale, period.restStart, period.restEnd),
        })}
      >
        {period.days.map((d) => {
          const s = DAY_STYLE[d.type];
          const date = new Date(`${d.date}T12:00:00Z`);
          return (
            <View
              key={d.date}
              accessible
              accessibilityLabel={`${formatWeekdayDayMonth(locale, d.date)}, ${dayWord(h, d.type)}`}
              style={{
                width: 60,
                minHeight: 76,
                borderRadius: 12,
                paddingHorizontal: 4,
                paddingVertical: 6,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: s.bg,
                borderWidth: 1,
                borderColor: s.border,
                gap: 2,
              }}
            >
              <Text style={{ fontSize: 11, color: s.text }}>{weekday[date.getUTCDay()]}</Text>
              <Text style={{ fontSize: 16, fontWeight: '700', color: s.text }}>
                {date.getUTCDate()}
              </Text>
              <Ionicons name={DAY_ICON[d.type]} size={12} color={s.text} />
              <Text
                style={{ fontSize: 10, lineHeight: 12, color: s.text, textAlign: 'center' }}
                numberOfLines={2}
              >
                {dayWord(h, d.type)}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {period.workingSaturdays.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Ionicons name="briefcase-outline" size={16} color={colors.muted} />
          <Text style={[styles.muted, { flex: 1 }]}>
            {format(h.workingSaturday, {
              dates: period.workingSaturdays
                .map((d) => formatWeekdayDayMonth(locale, d))
                .join(', '),
            })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function HolidayLegend() {
  const { t } = useI18n();
  const types: DayType[] = ['holiday', 'transferred', 'weekend'];
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}
      accessibilityLabel={t.holidays.legendTitle}
    >
      {types.map((type) => (
        <View key={type} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: DAY_STYLE[type].bg,
              borderWidth: 1,
              borderColor: DAY_STYLE[type].border,
            }}
          >
            <Ionicons name={DAY_ICON[type]} size={14} color={DAY_STYLE[type].text} />
          </View>
          <Text style={{ color: colors.text }}>{dayWord(t.holidays, type)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Explore: next published rest span (hidden when none). */
export function NextHolidayCard({ reloadToken }: { reloadToken: number }) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [list, setList] = useState<HolidayPeriod[] | null>(null);
  useEffect(() => {
    session.more
      .holidays(locale)
      .then((r) => setList(r.periods))
      .catch(() => setList([]));
  }, [session.more, locale, reloadToken]);
  const p = list?.[0];
  if (!p) return null;
  const h = t.holidays;
  const ongoing = p.dealStatus === 'ongoing';
  const left = ongoing ? h.ongoing : plural(locale, h.daysLeft, p.daysUntil);
  const range = formatDayRange(locale, p.restStart, p.restEnd);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={format(h.cardA11y, { name: p.name, range, left })}
      onPress={() => router.push({ pathname: '/holidays/[id]', params: { id: p.id } })}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.brandSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="heart-circle-outline" size={26} color={colors.brand} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>
            {h.nextHoliday.toUpperCase()}
          </Text>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{p.name}</Text>
          <Text style={{ fontWeight: '600', color: colors.text }}>{left}</Text>
          <Text style={styles.muted}>{`${range} · ${plural(locale, h.spanDays, p.spanDays)}`}</Text>
          {!session.me && !ongoing ? <Text style={styles.muted}>{h.signInPrompt}</Text> : null}
          {ongoing && list?.[1] ? (
            <Text style={styles.muted}>{format(h.nextAfter, { name: list[1].name })}</Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Card>
    </Pressable>
  );
}

/** "Bayramdan əvvəl xatırlat" switch + kind chips (saved on change, reverts on failure). */
export function HolidayReminderCard() {
  const { t } = useI18n();
  const session = useSession();
  const h = t.holidays;
  const [s, setS] = useState<HolidayReminderSettings | null>(null);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!session.me) return;
    session.more
      .holidayReminders()
      .then(setS)
      .catch(() => setS(null));
  }, [session.me, session.more]);
  if (!session.me || !s) return null;
  const save = async (next: { enabled: boolean; kinds: HolidayKind[] }) => {
    const prev = s;
    setS({ ...s, ...next });
    setBusy(true);
    setStatus('idle');
    try {
      setS(await session.more.setHolidayReminders(next));
      setStatus('saved');
    } catch {
      setS(prev);
      setStatus('error');
    } finally {
      setBusy(false);
    }
  };
  const all = s.kinds.length === 0;
  return (
    <Card style={{ gap: 10 }}>
      <Toggle
        variant="switch"
        label={h.remindSwitch}
        description={h.remindHint}
        value={s.enabled}
        disabled={busy}
        onChange={(v) => void save({ enabled: v, kinds: s.kinds })}
      />
      {s.enabled ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{h.remindKinds}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip
              label={h.remindAll}
              selected={all}
              onPress={() => !all && void save({ enabled: true, kinds: [] })}
            />
            {HOLIDAY_KINDS.map((k) => {
              const on = s.kinds.includes(k);
              return (
                <Chip
                  key={k}
                  label={h.kind[k]}
                  selected={on}
                  onPress={() =>
                    void save({
                      enabled: true,
                      kinds: on ? s.kinds.filter((x) => x !== k) : [...s.kinds, k],
                    })
                  }
                />
              );
            })}
          </View>
        </View>
      ) : null}
      {s.enabled && !s.hasChannel ? <Notice text={h.remindNoChannel} /> : null}
      {status === 'saved' ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.success }}>
          {h.remindSaved}
        </Text>
      ) : null}
      {status === 'error' ? <Notice tone="error" text={h.remindError} /> : null}
    </Card>
  );
}

const CHIPS: HolidayVisaFilter[] = ['all', 'free', 'easy', 'required'];
export const chipLabel = (h: Th, f: HolidayVisaFilter) =>
  f === 'all' ? h.visaAll : f === 'free' ? h.visaFree : f === 'easy' ? h.visaEasy : h.visaRequired;

function VisaNote({ trip }: { trip: HolidayTripsResult['trips'][number] }) {
  const { t } = useI18n();
  const router = useRouter();
  const h = t.holidays;
  if (trip.group === 'free') return null;
  const openGuide = () =>
    trip.slug && router.push({ pathname: '/visa/[slug]', params: { slug: trip.slug } });
  if (trip.group === 'easy')
    return (
      <View style={{ gap: 4 }}>
        <Text style={styles.muted}>{h.easyNote}</Text>
        {trip.slug ? (
          <Pressable accessibilityRole="link" onPress={openGuide} hitSlop={10}>
            <Text style={{ color: colors.brand, fontWeight: '600' }}>{h.visaGuideShort}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  const lead = trip.lead;
  const leadText = !lead
    ? null
    : lead.ok
      ? lead.typicalProcessingDays
        ? format(h.leadOkRule, { days: lead.daysLeft, processing: lead.typicalProcessingDays })
        : format(h.leadOkDefault, { days: lead.daysLeft })
      : `${format(h.leadTight, { days: lead.daysLeft })}${
          lead.typicalProcessingDays
            ? ` (${format(h.leadTightRule, { processing: lead.typicalProcessingDays })})`
            : ''
        }`;
  return (
    <View
      accessibilityRole="summary"
      style={{ backgroundColor: colors.dangerBg, borderRadius: 12, padding: 10, gap: 6 }}
    >
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Ionicons name="warning-outline" size={16} color="#9f1d1d" />
        <Text style={{ color: colors.dangerText, fontWeight: '700', flex: 1 }}>
          {h.requiredWarning}
        </Text>
      </View>
      {leadText ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Ionicons
            name={lead?.ok ? 'calendar-outline' : 'close-circle-outline'}
            size={16}
            color="#7f1d1d"
          />
          <Text style={{ color: colors.dangerText, flex: 1, fontWeight: lead?.ok ? '400' : '700' }}>
            {leadText}
          </Text>
        </View>
      ) : null}
      {trip.slug ? <Button label={h.visaGuideLink} kind="secondary" onPress={openGuide} /> : null}
    </View>
  );
}

/** Deals of one eligible period: visa chips (radio), up to 6 cards, "Daha çox axtar". */
export function HolidayDeals({
  period,
  limit,
  chips = true,
}: {
  period: HolidayPeriod;
  limit?: number;
  chips?: boolean;
}) {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const h = t.holidays;
  const [visa, setVisa] = useState<HolidayVisaFilter>('all');
  const [data, setData] = useState<HolidayTripsResult | null>(null);
  const [error, setError] = useState<'error' | 'rateLimited' | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await session.more.holidayTrips(period.id, visa, locale));
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'rate_limited' ? 'rateLimited' : 'error');
    }
  }, [session.more, period.id, visa, locale]);
  useEffect(() => {
    void load();
  }, [load]);

  if (error)
    return (
      <Card style={{ gap: 10 }}>
        <Text style={styles.muted}>{h[error]}</Text>
        <Button label={h.retry} kind="secondary" onPress={() => void load()} />
      </Card>
    );
  if (!data)
    return (
      <View style={{ paddingVertical: 20 }} accessibilityLabel={t.mobile.common.loading}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  const total = data.counts.free + data.counts.easy + data.counts.required;
  const list = limit ? data.trips.slice(0, limit) : data.trips;
  const seeMore = (
    <Button
      label={h.seeMore}
      kind="secondary"
      onPress={() =>
        router.push({
          pathname: '/search',
          params: {
            origin: data.origin,
            departDate: data.restStart,
            returnDate: data.restEnd,
          },
        })
      }
    />
  );
  return (
    <View style={{ gap: 10, opacity: data.visa === visa ? 1 : 0.6 }}>
      <Text style={{ fontWeight: '600', color: colors.text }}>
        {format(h.dealsTitle, {
          origin: data.origin,
          range: formatDayRange(locale, data.restStart, data.restEnd),
        })}
      </Text>
      {data.isMock ? <Notice text={h.mockNotice} /> : null}
      {total === 0 ? (
        <Card style={{ gap: 10 }}>
          <Text style={styles.muted}>{h.dealsEmpty}</Text>
          {seeMore}
        </Card>
      ) : (
        <>
          {chips ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={h.visaFilterLabel}
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            >
              {CHIPS.map((f) => (
                <Chip
                  key={f}
                  radio
                  label={
                    f === 'all'
                      ? chipLabel(h, f)
                      : format(h.visaCount, { label: chipLabel(h, f), count: data.counts[f] })
                  }
                  selected={visa === f}
                  onPress={() => setVisa(f)}
                />
              ))}
            </View>
          ) : null}
          <Text style={styles.muted}>{h.sortedByTotal}</Text>
          {list.length === 0 ? (
            <Card style={{ gap: 10 }}>
              <Text style={styles.muted}>{h.chipEmpty}</Text>
              <Button label={h.showAll} kind="secondary" onPress={() => setVisa('all')} />
            </Card>
          ) : (
            list.map((o) => (
              <TripOptionCard
                key={o.destinationCode}
                trip={o}
                currency={data.currency}
                origin={data.origin}
                visaNote={<VisaNote trip={o} />}
              />
            ))
          )}
          {seeMore}
        </>
      )}
    </View>
  );
}

/** Lines for spans without deals. */
export function NoDealsLine({ period }: { period: HolidayPeriod }) {
  const { t } = useI18n();
  const router = useRouter();
  const h = t.holidays;
  if (period.dealStatus === 'short') return <Text style={styles.muted}>{h.shortBreak}</Text>;
  if (period.dealStatus !== 'beyond') return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.muted}>{h.pricesLater}</Text>
      <Button
        label={h.setAlert}
        kind="secondary"
        onPress={() =>
          router.push({
            pathname: '/alerts/new',
            params: {
              departFrom: period.restStart,
              departTo: period.restStart,
              nights: String(period.spanDays - 1),
            },
          })
        }
      />
    </View>
  );
}
