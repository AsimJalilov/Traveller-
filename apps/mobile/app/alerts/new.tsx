import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  ApiError,
  alertPrefill,
  errorMessageKey,
  type AlertOptions,
  type Channel,
} from '@/api-core';
import { useI18n } from '@/i18n';
import { format, isoDayFromToday, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { DateField } from '@/date-field';
import { Button, Card, Chip, Disclosure, ErrorState, Loading, Notice, Toggle, styles } from '@/ui';

const NIGHTS = [3, 5, 7, 10, 14];
export default function NewAlert() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const ta = t.alerts;
  const prefill =
    alertPrefill(
      useLocalSearchParams<{
        origin?: string;
        destination?: string;
        depart?: string;
        nights?: string;
        max?: string;
      }>(),
    );
  const [opts, setOpts] = useState<AlertOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState(prefill.destination ?? '');
  const [departFrom, setDepartFrom] = useState(prefill.depart ?? isoDayFromToday(14));
  const [departTo, setDepartTo] = useState(prefill.depart ?? isoDayFromToday(44));
  const [nights, setNights] = useState(prefill.nights ?? 5);
  const [maxPrice, setMaxPrice] = useState(prefill.max ?? '');
  const [drop, setDrop] = useState<number | null>(15);
  const [notifyRise, setNotifyRise] = useState(true);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoadError(null);
    try {
      const o = await session.features.alertOptions(locale);
      setOpts(o);
      setOrigin(prefill.origin ?? o.origin);
      setChannels(
        (['push', 'telegram', 'email'] as Channel[]).filter((c) => o.channels[c]).slice(0, 1),
      );
    } catch (e) {
      setLoadError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  if (loadError) return <ErrorState message={loadError} onRetry={() => void load()} />;
  if (!opts) return <Loading />;

  const err = (field: string) => {
    const code = errors[field];
    if (!code) return null;
    const text = (ta.errors as Record<string, string>)[code] ?? ta.errors.generic;
    return <Text style={{ color: colors.danger, marginTop: 4 }}>{text}</Text>;
  };

  const submit = async () => {
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      const a = await session.features.createAlert({
        origin,
        destination,
        departFrom,
        departTo,
        nights,
        maxPrice: Number(maxPrice.replace(',', '.')),
        dropPercent: drop,
        notifyRise: drop !== null && notifyRise,
        channels,
      });
      router.replace({ pathname: '/alerts/[id]', params: { id: a.id } });
    } catch (e) {
      if (e instanceof ApiError && e.errors) setErrors(e.errors);
      else if (e instanceof ApiError && e.code === 'limit') setFormError(ta.errors.limit_reached);
      else setFormError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  // A hidden field with an error opens "Seçimlər".
  const optionsError = ['origin', 'nights', 'dropPercent', 'channels'].some((f) => errors[f]);
  const channelLabels: Record<Channel, string> = {
    push: t.mobile.push.channelPush,
    telegram: ta.form.channelTelegram,
    email: ta.form.channelEmail,
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Card style={{ gap: 16 }}>
        <View>
          <Text style={styles.label}>{ta.form.destination}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {opts.destinations.map((d) => (
              <Chip
                key={d.code}
                label={`${d.flag} ${d.name}`}
                selected={destination === d.code}
                onPress={() => setDestination(d.code)}
              />
            ))}
          </View>
          {err('destination')}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <DateField
              label={ta.form.departFrom}
              value={departFrom}
              onChange={setDepartFrom}
              hint={t.mobile.alerts.datesHint}
            />
            {err('departFrom')}
          </View>
          <View style={{ flex: 1 }}>
            <DateField
              label={ta.form.departTo}
              value={departTo}
              onChange={setDepartTo}
              hint={t.mobile.alerts.datesHint}
            />
            {err('departTo')}
          </View>
        </View>
        <View>
          <Text style={styles.label}>{`${ta.form.maxPrice} (${opts.currency})`}</Text>
          <TextInput
            value={maxPrice}
            onChangeText={setMaxPrice}
            style={styles.input}
            keyboardType="decimal-pad"
            accessibilityLabel={`${ta.form.maxPrice} (${opts.currency})`}
            accessibilityHint={ta.form.maxPriceHint}
          />
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
            {`${ta.form.maxPriceHint}. ${format(ta.form.priceIn, { currency: opts.currency })}`}
          </Text>
          {err('maxPrice')}
        </View>
        <Disclosure
          key={optionsError ? 'open' : 'closed'}
          standalone
          defaultOpen={optionsError}
          title={t.common.options}
          value={`${origin} · ${plural(locale, ta.form.nightsCount, nights)}${drop !== null ? ` · ${drop}%` : ''}`}
        >
          <View>
            <Text style={styles.label}>{ta.form.origin}</Text>
            <TextInput
              value={origin}
              onChangeText={(v) => setOrigin(v.toUpperCase())}
              style={styles.input}
              autoCapitalize="characters"
              maxLength={3}
              accessibilityLabel={ta.form.origin}
            />
            {err('origin')}
          </View>
          <View>
            <Text style={styles.label}>{ta.form.nights}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {NIGHTS.map((n) => (
                <Chip
                  key={n}
                  label={plural(locale, ta.form.nightsCount, n)}
                  selected={nights === n}
                  onPress={() => setNights(n)}
                />
              ))}
            </View>
          </View>
          <View>
            <Text style={styles.label}>{ta.form.dropPercent}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip
                label={ta.form.dropNone}
                selected={drop === null}
                onPress={() => setDrop(null)}
              />
              {opts.dropPercentOptions.map((p) => (
                <Chip
                  key={p}
                  label={format(ta.form.dropOption, { percent: p })}
                  selected={drop === p}
                  onPress={() => setDrop(p)}
                />
              ))}
            </View>
            {drop !== null ? (
              <View style={{ marginTop: 8 }}>
                <Toggle label={ta.form.notifyRise} value={notifyRise} onChange={setNotifyRise} />
                <Text style={[styles.muted, { fontSize: 13 }]}>{ta.form.notifyRiseHint}</Text>
              </View>
            ) : null}
          </View>
          <View>
            <Text style={styles.label}>{ta.form.channels}</Text>
            {(['push', 'telegram', 'email'] as Channel[]).map((c) =>
              opts.channels[c] ? (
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
            {!opts.channels.push ? (
              <Text style={[styles.muted, { fontSize: 13 }]}>{t.mobile.push.enable}</Text>
            ) : null}
            {err('channels')}
          </View>
        </Disclosure>
        {formError ? <Notice text={formError} tone="error" /> : null}
        <Button label={ta.form.submit} kind="filled" onPress={() => void submit()} busy={busy} />
      </Card>
    </ScrollView>
  );
}
