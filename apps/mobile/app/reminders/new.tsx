import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  ApiError,
  errorMessageKey,
  type Channel,
  type ChecklistSummary,
  type Reach,
} from '@/api-core';
import { useI18n } from '@/i18n';
import { WEEK_ORDER, isTime } from '@/reminder-days';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, Toggle, styles } from '@/ui';

function deviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export default function NewReminder() {
  const params = useLocalSearchParams<{ destination?: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const tr = t.reminders;
  const [lists, setLists] = useState<ChecklistSummary[] | null>(null);
  const [reach, setReach] = useState<Reach | null>(null);
  const [zones, setZones] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [destination, setDestination] = useState(params.destination ?? '');
  const [days, setDays] = useState<number[]>([1]);
  const [time, setTime] = useState('09:00');
  const [timezone, setTimezone] = useState('Asia/Baku');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoadError(null);
    try {
      const [l, r] = await Promise.all([
        session.features.checklists(session.passport, locale),
        session.features.reminders(),
      ]);
      setLists(l.items);
      setReach(r.channels);
      setZones(r.timezones);
      const dz = deviceZone();
      if (dz && r.timezones.includes(dz)) setTimezone(dz);
      setChannels(
        (['push', 'telegram', 'email'] as Channel[]).filter((c) => r.channels[c]).slice(0, 1),
      );
    } catch (e) {
      setLoadError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  if (loadError) return <ErrorState message={loadError} onRetry={() => void load()} />;
  if (!lists || !reach) return <Loading />;
  if (lists.length === 0)
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tr.noChecklists} />
      </View>
    );

  const err = (field: string) => {
    const code = errors[field];
    if (!code) return null;
    const text = (tr.errors as Record<string, string>)[code] ?? tr.errors.invalid;
    return <Text style={{ color: colors.danger, marginTop: 4 }}>{text}</Text>;
  };

  const submit = async () => {
    setErrors({});
    setFormError(null);
    if (!isTime(time)) return setErrors({ timeOfDay: 'time' });
    setBusy(true);
    try {
      await session.features.createReminder({
        destinationCode: destination,
        daysOfWeek: days,
        timeOfDay: time,
        timezone,
        channels,
      });
      router.replace('/reminders');
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else if (e instanceof ApiError && e.code === 'limit') setFormError(tr.errors.limit);
      else setFormError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  const short: readonly string[] = tr.dayShort;
  const channelLabels: Record<Channel, string> = {
    push: t.mobile.push.channelPush,
    telegram: t.alerts.form.channelTelegram,
    email: t.alerts.form.channelEmail,
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.muted, { fontSize: 13 }]}>{tr.honest}</Text>
      <Card style={{ gap: 16 }}>
        <View>
          <Text style={styles.label}>{tr.destination}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {lists.map((c) => (
              <Chip
                key={c.destinationCode}
                label={c.name}
                selected={destination === c.destinationCode}
                onPress={() => setDestination(c.destinationCode)}
              />
            ))}
          </View>
          {err('destinationCode')}
        </View>
        <View>
          <Text style={styles.label}>{tr.days}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip
              label={tr.weekdays}
              selected={days.length === 5 && !days.includes(0) && !days.includes(6)}
              onPress={() => setDays([1, 2, 3, 4, 5])}
            />
            <Chip
              label={tr.everyDay}
              selected={days.length === 7}
              onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {WEEK_ORDER.map((d) => (
              <Chip
                key={d}
                label={short[d] ?? String(d)}
                selected={days.includes(d)}
                onPress={() =>
                  setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])
                }
              />
            ))}
          </View>
          {err('daysOfWeek')}
        </View>
        <View>
          <Text style={styles.label}>{tr.time}</Text>
          <TextInput
            value={time}
            onChangeText={setTime}
            style={styles.input}
            maxLength={5}
            keyboardType="numbers-and-punctuation"
            accessibilityLabel={tr.time}
            accessibilityHint={t.mobile.reminders.timeHint}
          />
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
            {t.mobile.reminders.timeHint}
          </Text>
          {err('timeOfDay')}
        </View>
        <View>
          <Text style={styles.label}>{tr.timezone}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {zones.map((z) => (
              <Chip
                key={z}
                label={z.replace('_', ' ')}
                selected={timezone === z}
                onPress={() => setTimezone(z)}
              />
            ))}
          </View>
          {err('timezone')}
        </View>
        <View>
          <Text style={styles.label}>{tr.channels}</Text>
          {(['push', 'telegram', 'email'] as Channel[]).map((c) =>
            reach[c] ? (
              <Toggle
                key={c}
                label={channelLabels[c]}
                value={channels.includes(c)}
                onChange={(v) =>
                  setChannels(v ? [...channels, c] : channels.filter((x) => x !== c))
                }
              />
            ) : null,
          )}
          {err('channels')}
        </View>
        {formError ? <Notice text={formError} tone="error" /> : null}
        <Button label={tr.create} onPress={() => void submit()} busy={busy} />
      </Card>
    </ScrollView>
  );
}
