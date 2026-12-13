import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError, errorMessageKey, type Destination, type NewPlan } from '@/api-core';
import { useI18n } from '@/i18n';
import { isoDayFromToday } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, Loading, Notice, SignInPrompt, styles } from '@/ui';

const SPOTS = [1, 2, 3, 4, 5];

export default function NewPlanScreen() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const f = t.buddy.form;
  const errs = t.buddy.errors as unknown as Record<string, string>;
  const [countries, setCountries] = useState<Destination[] | null>(null);
  const [plan, setPlan] = useState<NewPlan>({
    destinationCode: '',
    city: '',
    startDate: isoDayFromToday(30),
    endDate: isoDayFromToday(37),
    spots: 1,
    budgetUsd: '',
    description: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    session.api
      .destinations(session.passport, locale, 'all')
      .then((r) => setCountries([...r.items].sort((a, b) => a.name.localeCompare(b.name, locale))))
      .catch(() => setCountries([]));
  }, [locale, session.api, session.passport]);

  if (!session.me) return <SignInPrompt />;
  if (!countries) return <Loading />;

  const set = <K extends keyof NewPlan>(k: K, v: NewPlan[K]) => setPlan({ ...plan, [k]: v });
  const err = (field: string) => {
    const code = errors[field];
    return code ? (
      <Text style={{ color: colors.danger, marginTop: 4 }}>{errs[code] ?? errs.generic}</Text>
    ) : null;
  };

  const submit = async () => {
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      const { id } = await session.more.createPlan(plan);
      router.replace({ pathname: '/buddy/plans/[id]', params: { id } });
    } catch (e) {
      if (e instanceof ApiError && e.errors) {
        setErrors(e.errors);
        setFormError(errs.form ?? null);
      } else if (e instanceof ApiError && e.code === 'limit') setFormError(errs.limit ?? null);
      else
        setFormError(t.mobile.common[errorMessageKey(e) ?? 'networkError'] ?? errs.generic ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.h1} accessibilityRole="header">
        {f.title}
      </Text>
      <Card style={{ gap: 16 }}>
        <View>
          <Text style={styles.label}>{f.destination}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {countries.map((c) => (
              <Chip
                key={c.code}
                label={`${c.flag} ${c.name}`}
                selected={plan.destinationCode === c.code}
                onPress={() => set('destinationCode', c.code)}
              />
            ))}
          </ScrollView>
          {err('destinationCode')}
        </View>
        <View>
          <Text style={styles.label}>{`${f.city} · ${f.optional}`}</Text>
          <TextInput
            value={plan.city}
            onChangeText={(v) => set('city', v)}
            style={styles.input}
            maxLength={80}
            accessibilityLabel={f.city}
          />
          {err('city')}
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{f.start}</Text>
            <TextInput
              value={plan.startDate}
              onChangeText={(v) => set('startDate', v)}
              style={styles.input}
              maxLength={10}
              accessibilityLabel={f.start}
              accessibilityHint={t.mobile.buddy.datesHint}
            />
            {err('startDate')}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{f.end}</Text>
            <TextInput
              value={plan.endDate}
              onChangeText={(v) => set('endDate', v)}
              style={styles.input}
              maxLength={10}
              accessibilityLabel={f.end}
              accessibilityHint={t.mobile.buddy.datesHint}
            />
            {err('endDate')}
          </View>
        </View>
        <Text style={[styles.muted, { fontSize: 13, marginTop: -8 }]}>
          {t.mobile.buddy.datesHint}
        </Text>
        <View>
          <Text style={styles.label}>{f.spots}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SPOTS.map((n) => (
              <Chip
                key={n}
                label={String(n)}
                selected={plan.spots === n}
                onPress={() => set('spots', n)}
              />
            ))}
          </View>
          {err('spots')}
        </View>
        <View>
          <Text style={styles.label}>{`${f.budget} · ${f.optional}`}</Text>
          <TextInput
            value={plan.budgetUsd}
            onChangeText={(v) => set('budgetUsd', v.replace(/[^\d]/g, ''))}
            style={styles.input}
            keyboardType="number-pad"
            accessibilityLabel={f.budget}
          />
          {err('budgetUsd')}
        </View>
        <View>
          <Text style={styles.label}>{f.description}</Text>
          <TextInput
            value={plan.description}
            onChangeText={(v) => set('description', v)}
            multiline
            maxLength={1000}
            style={[styles.input, { minHeight: 120, textAlignVertical: 'top' }]}
            accessibilityLabel={f.description}
            accessibilityHint={f.descriptionHint}
          />
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>{f.descriptionHint}</Text>
          {err('description')}
        </View>
        {formError ? <Notice text={formError} tone="error" /> : null}
        <Button label={f.submit} busy={busy} onPress={() => void submit()} />
      </Card>
    </ScrollView>
  );
}
