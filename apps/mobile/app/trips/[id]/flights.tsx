import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert as NativeAlert,
  Linking,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { AppIcon } from '@/app-icon';
import { apiBaseUrl } from '@/config';
import { DateField } from '@/date-field';
import {
  markFlightsChanged,
  type BookingChange,
  type FlightCard,
  type FlightDisplayState,
  type FlightSegment,
  type TripFlights,
} from '@/flights-api';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, radii, semantic, textStyle } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, MoreButton, Notice, styles } from '@/ui';

/** State badge colours: icon + word, never colour alone. */
function pill(state: FlightDisplayState) {
  switch (state) {
    case 'scheduled':
    case 'landed':
      return { bg: colors.successBg, fg: colors.success, ion: 'checkmark-circle' as const };
    case 'delayed':
      return { bg: colors.warnBg, fg: colors.warnText, ion: 'warning' as const };
    case 'cancelled':
      return { bg: colors.dangerBg, fg: colors.dangerText, ion: 'close-circle' as const };
    case 'diverted':
      return { bg: colors.dangerBg, fg: colors.dangerText, ion: 'git-branch' as const };
    case 'departed':
      return { bg: colors.brandSoft, fg: colors.brandText, ion: 'airplane' as const };
    default:
      return { bg: colors.subtle, fg: colors.muted, ion: 'time-outline' as const };
  }
}

const SF: Record<string, Parameters<typeof AppIcon>[0]['sf']> = {
  'checkmark-circle': 'checkmark.circle.fill',
  warning: 'exclamationmark.triangle.fill',
  'close-circle': 'xmark.circle.fill',
  'git-branch': 'arrow.triangle.branch',
  airplane: 'airplane',
  'time-outline': 'clock',
};

function StatePill({ state, text }: { state: FlightDisplayState; text: string }) {
  const p = pill(state);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: p.bg,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
        alignSelf: 'flex-start',
      }}
    >
      <AppIcon sf={SF[p.ion] ?? 'clock'} ion={p.ion} size={14} color={p.fg} />
      <Text style={[textStyle.footnote, { color: p.fg, fontWeight: '600' }]}>{text}</Text>
    </View>
  );
}

/** "10:00" or "13:20 (əvvəl 10:00)" — the new time first. */
const timeText = (at: string | null, now: string | null, before: string) =>
  !at ? '' : now ? `${now} (${before} ${at})` : at;

function FlightItem({
  f,
  thresholds,
  onThreshold,
  onRemove,
  onOpen,
}: {
  f: FlightCard;
  thresholds: number[];
  onThreshold: (n: number) => void;
  onRemove: () => void;
  onOpen: (href: string) => void;
}) {
  const { t } = useI18n();
  const fa = t.flightAlerts;
  const route =
    f.from || f.to
      ? `${f.from ?? fa.airportUnknown} ${timeText(f.depTime, f.depNewTime, fa.before)} → ${
          f.to ?? fa.airportUnknown
        } ${timeText(f.arrTime, f.arrNewTime, fa.before)}${f.dayShift ? ` ${f.dayShift}` : ''}`
      : null;
  const place = [
    f.terminal ? format(fa.terminal, { value: f.terminal }) : null,
    f.gate ? format(fa.gate, { value: f.gate }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={[textStyle.headline, { color: semantic.label }]}>
            {`${f.number} · ${f.dateText}`}
          </Text>
          <StatePill state={f.state} text={f.stateText} />
        </View>
        <MoreButton
          label={`${fa.menu}: ${f.number}`}
          actions={[
            ...thresholds.map((n) => ({
              label: `${n === f.delayThreshold ? '✓ ' : ''}${format(fa.form.thresholdOption, {
                minutes: n,
              })}`,
              onPress: () => onThreshold(n),
            })),
            { label: fa.remove, onPress: onRemove, destructive: true },
          ]}
        />
      </View>
      {route ? (
        <Text style={[textStyle.body, { color: semantic.label }]}>
          {route}
          <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
            {` (${fa.localTime})`}
          </Text>
        </Text>
      ) : null}
      {place ? (
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>{place}</Text>
      ) : null}
      {f.lines.map((l) => (
        <Text key={l} style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
          {l}
        </Text>
      ))}
      {f.note ? (
        <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>{f.note}</Text>
      ) : null}
      {f.compensationHref ? (
        <View style={{ gap: 2 }}>
          <Text style={[textStyle.subhead, { color: semantic.label }]}>{fa.compensationHint}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => f.compensationHref && onOpen(f.compensationHref)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: semantic.tint, fontWeight: '700' }}>{fa.compensation}</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
        {[f.updatedText, f.fromBooking ? fa.fromBooking : null, f.mock ? fa.mock : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </Card>
  );
}

const seg = (s: FlightSegment) =>
  `${s.flight} · ${s.day} · ${s.from} ${s.depTime} → ${s.to} ${s.arrTime}`;

function ChangeItem({ c, onOpen }: { c: BookingChange; onOpen: (href: string) => void }) {
  const { t } = useI18n();
  const b = t.flightAlerts.booking;
  return (
    <Card style={{ gap: 6, backgroundColor: c.resolved ? undefined : colors.warnBg }}>
      <Text accessibilityRole="header" style={[textStyle.headline, { color: semantic.label }]}>
        {c.title}
      </Text>
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
        {`${c.statusText} · ${c.detectedText}`}
      </Text>
      {c.removed.length ? (
        <View style={{ gap: 2 }}>
          <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, fontWeight: '600' }]}>
            {b.was}
          </Text>
          {c.removed.map((s, i) => (
            <Text
              key={i}
              style={[
                textStyle.subhead,
                { color: semantic.secondaryLabel, textDecorationLine: 'line-through' },
              ]}
            >
              {seg(s)}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 2 }}>
        <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, fontWeight: '600' }]}>
          {b.now}
        </Text>
        {c.added.length ? (
          c.added.map((s, i) => (
            <Text key={i} style={[textStyle.subhead, { color: semantic.label, fontWeight: '600' }]}>
              {seg(s)}
            </Text>
          ))
        ) : (
          <Text style={[textStyle.subhead, { color: semantic.label, fontWeight: '600' }]}>
            {b.cancelledText}
          </Text>
        )}
      </View>
      {!c.resolved ? (
        <>
          <Text style={[textStyle.subhead, { color: semantic.label, fontWeight: '600' }]}>
            {b.whatToDo}
          </Text>
          <Text style={[textStyle.subhead, { color: semantic.label }]}>{b.guidance}</Text>
          {c.supportHref ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => c.supportHref && void Linking.openURL(c.supportHref)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: semantic.tint, fontWeight: '700' }}>{b.support}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => onOpen(c.bookingHref)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: semantic.tint, fontWeight: '700' }}>{b.seeBooking}</Text>
          </Pressable>
        </>
      ) : null}
    </Card>
  );
}

/**
 * "Uçuş statusu" for one trip: tracked flights with the live state, airline changes on its
 * bookings, add form (flight number, local departure day, delay threshold).
 */
export default function TripFlightsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const fa = t.flightAlerts;
  const f = fa.form;
  const session = useSession();
  const [data, setData] = useState<TripFlights | null>(null);
  const [hasChannel, setHasChannel] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [number, setNumber] = useState('');
  const [date, setDate] = useState('');
  const [threshold, setThreshold] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, trip] = await Promise.all([
        session.flights.list(id, locale),
        session.more.trip(id, locale),
      ]);
      setData(list);
      setHasChannel(trip.hasChannel);
      setDate((d) => d || (trip.startDate >= list.window.min ? trip.startDate : list.window.min));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.flights, session.more, id, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const open = (href: string) =>
    void Linking.openURL(href.startsWith('http') ? href : `${apiBaseUrl()}${href}`);
  const errText = (code: string | undefined) =>
    code
      ? format(fa.errors[code as keyof typeof fa.errors] ?? fa.errors.generic, {
          limit: data.limit,
        })
      : null;
  const thr = threshold ?? data.defaultThreshold;

  const add = async () => {
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    try {
      await session.flights.add(id, { flightNumber: number, date, delayThreshold: thr }, locale);
      markFlightsChanged(id);
      setAdding(false);
      setNumber('');
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.errors) setFieldErrors(e.errors);
      else if (e instanceof ApiError && e.status !== 0) setFormError(errText(e.code));
      else setFormError(t.mobile.common.networkError);
    } finally {
      setBusy(false);
    }
  };

  const act = async (run: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await run();
      markFlightsChanged(id);
      await load();
    } catch {
      setActionError(fa.errors.generic);
    }
  };
  const remove = (flight: FlightCard) =>
    NativeAlert.alert(fa.removeConfirmTitle, fa.removeConfirm, [
      { text: f.cancel, style: 'cancel' },
      {
        text: fa.remove,
        style: 'destructive',
        onPress: () => void act(() => session.flights.remove(flight.id)),
      },
    ]);

  const full = data.count >= data.limit;
  const numErr = errText(fieldErrors.flightNumber);
  const dateErr = errText(fieldErrors.date);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: fa.rowTitle }} />
      {data.bookingChanges.map((c) => (
        <ChangeItem key={c.id} c={c} onOpen={open} />
      ))}
      {data.flights.length === 0 ? <Text style={styles.muted}>{fa.intro}</Text> : null}
      {data.flights.map((fl) => (
        <FlightItem
          key={fl.id}
          f={fl}
          thresholds={data.thresholds}
          onThreshold={(n) => void act(() => session.flights.setThreshold(fl.id, n, locale))}
          onRemove={() => remove(fl)}
          onOpen={open}
        />
      ))}
      {actionError ? <Notice tone="error" text={actionError} /> : null}
      {full ? (
        <Text style={styles.muted}>{format(fa.limitText, { limit: data.limit })}</Text>
      ) : adding ? (
        <Card style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={[textStyle.headline, { color: semantic.label }]}>
            {f.title}
          </Text>
          <View style={{ gap: 6 }}>
            <Text style={{ fontWeight: '600', color: semantic.label }}>{f.number}</Text>
            <TextInput
              value={number}
              onChangeText={(v) => setNumber(v.toUpperCase())}
              placeholder={f.numberPlaceholder}
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              accessibilityLabel={f.number}
              accessibilityHint={f.numberHint}
              style={[
                styles.input,
                numErr ? { borderColor: semantic.destructive } : null,
                { borderRadius: radii.control },
              ]}
            />
            <Text
              style={[
                textStyle.footnote,
                { color: numErr ? semantic.destructive : semantic.secondaryLabel },
              ]}
            >
              {numErr ?? f.numberHint}
            </Text>
          </View>
          <View style={{ gap: 6 }}>
            <DateField
              label={f.date}
              value={date}
              onChange={setDate}
              min={data.window.min}
              max={data.window.max}
            />
            <Text
              style={[
                textStyle.footnote,
                { color: dateErr ? semantic.destructive : semantic.secondaryLabel },
              ]}
            >
              {dateErr ?? f.dateHint}
            </Text>
          </View>
          <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={f.threshold}>
            <Text style={{ fontWeight: '600', color: semantic.label }}>{f.threshold}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.thresholds.map((n) => (
                <Chip
                  key={n}
                  radio
                  label={format(f.thresholdOption, { minutes: n })}
                  selected={thr === n}
                  onPress={() => setThreshold(n)}
                />
              ))}
            </View>
          </View>
          {formError ? <Notice tone="error" text={formError} /> : null}
          <Button label={busy ? f.saving : f.submit} onPress={() => void add()} busy={busy} />
          <Button label={f.cancel} kind="plain" onPress={() => setAdding(false)} />
        </Card>
      ) : (
        <Button
          label={data.flights.length ? fa.addAnother : fa.add}
          kind="tinted"
          onPress={() => setAdding(true)}
        />
      )}
      <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
        {`${fa.disclaimer} ${hasChannel ? fa.channels : fa.noChannel}`}
      </Text>
    </ScrollView>
  );
}
