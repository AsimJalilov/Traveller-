import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { DateField } from '@/date-field';
import { useI18n } from '@/i18n';
import { countryName, format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, radii, semantic, textStyle } from '@/theme';
import {
  LAYOVER_BUCKETS,
  type HeldVisas,
  type LayoverBucket,
  type TransitResultView,
} from '@/transit-api';
import { HeldVisaChips, TransitResultList } from '@/transit-ui';
import { Button, Chip, ListSection, Notice, styles } from '@/ui';

const code3 = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);

const plusDays = (n: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

interface Via {
  key: number;
  airport: string;
  layover: LayoverBucket;
  leaves: boolean;
}

/**
 * Tranzit viza yoxlaması (guests too): the same fields as the web checker; results come from
 * the API and are never stored. Prefill: `?passport=&from=&to=&via=IST,DOH`.
 */
export default function TransitChecker() {
  const { t, locale } = useI18n();
  const c = t.transit.checker;
  const session = useSession();
  const p = useLocalSearchParams<{ passport?: string; from?: string; to?: string; via?: string }>();
  const passports = session.config?.passports ?? ['AZ'];
  const [passport, setPassport] = useState(
    p.passport && /^[A-Z]{2}$/.test(p.passport) ? p.passport : session.passport,
  );
  const [from, setFrom] = useState(code3(p.from ?? session.me?.homeAirport ?? ''));
  const [to, setTo] = useState(code3(p.to ?? ''));
  const [via, setVia] = useState<Via[]>(
    (p.via ? p.via.split(',').map(code3).filter(Boolean).slice(0, 3) : ['']).map((airport, i) => ({
      key: i,
      airport,
      layover: 'unknown',
      leaves: false,
    })),
  );
  const [held, setHeld] = useState<HeldVisas>({ visas: [], residence: [], none: false });
  const [heldAnswered, setHeldAnswered] = useState(false);
  const [date, setDate] = useState(plusDays(30));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | null>(null);
  const [result, setResult] = useState<TransitResultView | null>(null);

  // Switched off on the server: the entry rows are hidden; a deep link shows the plain notice.
  if (session.config && session.config.transitCheckEnabled === false)
    return (
      <View style={{ padding: 16 }}>
        <Notice text={t.transit.verdict.unknown} tone="warn" />
      </View>
    );

  const errText = (k: string) => {
    const code = errors[k];
    return code ? ((c.errors as Record<string, string>)[code] ?? c.errors.failed) : null;
  };
  const setV = (key: number, patch: Partial<Via>) =>
    setVia((l) => l.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  async function check() {
    setBusy(true);
    setTop(null);
    try {
      const r = await session.transit.check(
        {
          passport,
          from,
          to,
          via: via.map(({ airport, layover, leaves }) => ({ airport, layover, leaves })),
          heldVisas: heldAnswered ? held.visas : null,
          heldResidence: heldAnswered ? held.residence : null,
          travelDate: date,
        },
        locale,
      );
      setErrors({});
      setResult(r);
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && e.errors) setErrors(e.errors);
      else if (e instanceof ApiError && e.status === 429) setTop(t.mobile.common.rateLimited);
      else setTop(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  }

  const input = (
    value: string,
    onChange: (v: string) => void,
    label: string,
    err: string | null,
    ph: string,
  ) => (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(code3(v))}
        placeholder={ph}
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        accessibilityLabel={label}
        style={[
          styles.input,
          err ? { borderColor: semantic.destructive } : null,
          { borderRadius: radii.control },
        ]}
      />
      <Text
        style={[
          textStyle.footnote,
          { color: err ? semantic.destructive : semantic.secondaryLabel },
        ]}
      >
        {err ?? c.codeHint}
      </Text>
    </View>
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: t.transit.title }} />
      <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>{t.transit.intro}</Text>
      {top ? <Notice text={top} tone="error" /> : null}
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>{c.passport}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {passports.map((x) => (
            <Chip
              key={x}
              radio
              label={countryName(locale, x)}
              selected={passport === x}
              onPress={() => setPassport(x)}
            />
          ))}
        </View>
      </View>
      {input(from, setFrom, c.from, errText('from'), 'GYD')}
      {input(to, setTo, c.to, errText('to'), 'CDG')}

      <ListSection title={c.via}>
        {via.map((v, i) => (
          <View key={v.key} style={{ padding: 12, gap: 10 }}>
            {input(
              v.airport,
              (a) => setV(v.key, { airport: a }),
              format(c.viaAirport, { n: i + 1 }),
              errText(`via.${i}`),
              'IST',
            )}
            <Text style={styles.label}>
              {v.airport.length === 3 ? format(c.layoverFor, { airport: v.airport }) : c.layover}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {LAYOVER_BUCKETS.map((b) => (
                <Chip
                  key={b}
                  radio
                  label={c.buckets[b]}
                  selected={v.layover === b}
                  onPress={() => setV(v.key, { layover: b })}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
              <Text style={[textStyle.subhead, { color: semantic.label, flex: 1 }]}>
                {c.leaves}
              </Text>
              <Switch
                value={v.leaves}
                onValueChange={(x) => setV(v.key, { leaves: x })}
                accessibilityLabel={c.leaves}
              />
            </View>
            {via.length > 1 ? (
              <Button
                label={c.remove}
                kind="plain"
                onPress={() => setVia((l) => l.filter((x) => x.key !== v.key))}
              />
            ) : null}
          </View>
        ))}
      </ListSection>
      {errText('via') ? (
        <Text style={{ color: semantic.destructive }}>{errText('via')}</Text>
      ) : null}
      {via.length < 3 ? (
        <Button
          label={c.add}
          kind="plain"
          onPress={() =>
            setVia((l) => [
              ...l,
              { key: Date.now(), airport: '', layover: 'unknown', leaves: false },
            ])
          }
        />
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>{t.transit.held.title}</Text>
        <HeldVisaChips
          value={held}
          onChange={(v) => {
            setHeld(v);
            setHeldAnswered(true);
          }}
        />
        <Text style={styles.muted}>{t.transit.held.checkerNote}</Text>
      </View>
      <DateField label={c.date} value={date} onChange={setDate} />
      <Button label={busy ? c.checking : c.submit} onPress={() => void check()} busy={busy} />

      {result ? (
        <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={[textStyle.title2, { color: semantic.label }]}>
            {t.transit.summary}
          </Text>
          <TransitResultList view={result} />
        </View>
      ) : null}
    </ScrollView>
  );
}
