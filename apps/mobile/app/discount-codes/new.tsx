import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError } from '@/api-core';
import { DateField } from '@/date-field';
import { discountErrorKey } from '@/discount-code-card';
import {
  DISCOUNT_CATEGORIES,
  type DiscountCategory,
  type MyDiscountCodes,
} from '@/discount-codes-api';
import { useI18n } from '@/i18n';
import { plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import {
  Button,
  Card,
  Chip,
  ErrorState,
  Loading,
  Notice,
  SignInPrompt,
  Toggle,
  styles,
} from '@/ui';

type Field =
  | 'category'
  | 'brand'
  | 'code'
  | 'validUntil'
  | 'percent'
  | 'conditions'
  | 'declarations'
  | 'terms';
const DECLARATIONS = ['transferable', 'notPaid', 'free'] as const;

const plusDays = (n: number) =>
  new Date(Date.now() + 4 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

export default function NewDiscountCode() {
  const { t, locale } = useI18n();
  const tc = t.discountCodes;
  const session = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [poster, setPoster] = useState<MyDiscountCodes['poster'] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [category, setCategory] = useState<DiscountCategory | null>(
    DISCOUNT_CATEGORIES.find((c) => c === params.category) ?? null,
  );
  const [brand, setBrand] = useState('');
  const [code, setCode] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [percent, setPercent] = useState('');
  const [conditions, setConditions] = useState('');
  const [kind, setKind] = useState<'public' | 'single_use'>('public');
  const [declared, setDeclared] = useState<Record<string, boolean>>({});
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [topError, setTopError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session.me) return;
    session.discountCodes.mine().then(
      (m) => setPoster(m.poster),
      () => setLoadError(true),
    );
  }, [session.me, session.discountCodes]);

  if (!session.me) return <SignInPrompt />;
  if (loadError)
    return <ErrorState message={tc.errors.loadError} onRetry={() => setLoadError(false)} />;
  if (!poster) return <Loading />;
  if (poster.suspended)
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tc.errors.suspended} tone="error" />
      </View>
    );
  if (!poster.phoneVerified)
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 12 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{tc.errors.phoneRequired}</Text>
          <Button
            label={t.mobile.discountCodes.verifyPhoneWeb}
            onPress={() =>
              void Linking.openURL(
                session.webUrl(
                  `/buddy/verify?next=${encodeURIComponent(`/${locale}/discount-codes/new`)}`,
                  locale,
                ),
              )
            }
          />
        </Card>
      </View>
    );

  const msg = (k: string) => (tc.errors as Record<string, string>)[k] ?? tc.errors.invalid;

  const submit = async () => {
    const errs: Partial<Record<Field, string>> = {};
    if (!category) errs.category = msg('categoryRequired');
    if (!DECLARATIONS.every((d) => declared[d])) errs.declarations = msg('declarationsRequired');
    if (!poster.termsAccepted && !terms) errs.terms = msg('termsRequired');
    setErrors(errs);
    setTopError(null);
    if (Object.keys(errs).length || !category) return;
    setBusy(true);
    try {
      const r = await session.discountCodes.create({
        category,
        brand,
        code,
        validUntil,
        percent,
        conditions,
        kind,
        declarations: DECLARATIONS.filter((d) => declared[d]),
        acceptTerms: terms || poster.termsAccepted,
      });
      if (r.status === 'published')
        router.replace({ pathname: '/discount-codes/[id]', params: { id: r.id } });
      else router.replace('/discount-codes/mine');
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && e.errors) {
        const fe: Partial<Record<Field, string>> = {};
        for (const [f, c] of Object.entries(e.errors)) fe[f as Field] = msg(c);
        setErrors(fe);
        setTopError(plural(locale, tc.form.errorSummary, Object.keys(fe).length));
      } else if (e instanceof ApiError && e.status === 429) {
        setTopError(tc.errors.dailyLimit);
      } else if (e instanceof ApiError && e.code === 'terms_required') {
        setErrors({ terms: msg('termsRequired') });
      } else setTopError(msg(discountErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const err = (f: Field) =>
    errors[f] ? <Text style={{ color: colors.danger }}>{errors[f]}</Text> : null;
  const input = (
    f: Field,
    label: string,
    hint: string,
    value: string,
    set: (v: string) => void,
    extra: Partial<React.ComponentProps<typeof TextInput>> = {},
  ) => (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.muted, { fontSize: 13 }]}>{hint}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        accessibilityLabel={label}
        accessibilityHint={hint}
        style={[styles.input, errors[f] ? { borderColor: colors.danger } : null]}
        {...extra}
      />
      {err(f)}
    </View>
  );

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.h1} accessibilityRole="header">
        {tc.form.title}
      </Text>
      {topError ? <Notice text={topError} tone="error" /> : null}
      {poster.premoderated ? <Text style={styles.muted}>{tc.mineView.premodNote}</Text> : null}
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>{tc.fields.category}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DISCOUNT_CATEGORIES.map((c) => (
            <Chip
              radio
              key={c}
              label={tc.categories[c]}
              selected={category === c}
              onPress={() => setCategory(c)}
            />
          ))}
        </View>
        {err('category')}
      </View>
      {input('brand', tc.fields.brand, tc.form.brandHint, brand, setBrand, {
        maxLength: 40,
        autoCorrect: false,
      })}
      {input('code', tc.fields.code, tc.form.codeHint, code, (v) => setCode(v.toUpperCase()), {
        maxLength: 40,
        autoCapitalize: 'characters',
        autoCorrect: false,
      })}
      <View style={{ gap: 4 }}>
        <DateField
          label={tc.fields.validUntil}
          value={validUntil}
          onChange={setValidUntil}
          min={plusDays(0)}
          max={plusDays(365)}
          emptyLabel={t.mobile.discountCodes.pickDate}
        />
        <Text style={[styles.muted, { fontSize: 13 }]}>{tc.form.expiryHint}</Text>
        {err('validUntil')}
      </View>
      {input('percent', tc.fields.percent, tc.form.percentHint, percent, setPercent, {
        keyboardType: 'number-pad',
        maxLength: 2,
      })}
      <Notice text={tc.form.noLinksNote} />
      {input(
        'conditions',
        tc.fields.conditions,
        tc.form.conditionsHint,
        conditions,
        setConditions,
        {
          multiline: true,
          maxLength: 300,
          style: [
            styles.input,
            { minHeight: 100, paddingTop: 10 },
            errors.conditions ? { borderColor: colors.danger } : null,
          ],
        },
      )}
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>{tc.fields.kind}</Text>
        <Chip
          radio
          label={tc.kindOption.public}
          selected={kind === 'public'}
          onPress={() => setKind('public')}
        />
        <Text style={[styles.muted, { fontSize: 13 }]}>{tc.kindOption.publicHint}</Text>
        <Chip
          radio
          label={tc.kindOption.single_use}
          selected={kind === 'single_use'}
          onPress={() => setKind('single_use')}
        />
        <Text style={[styles.muted, { fontSize: 13 }]}>{tc.kindOption.singleUseHint}</Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={styles.label}>{tc.form.declarationsLegend}</Text>
        {DECLARATIONS.map((d) => (
          <Toggle
            key={d}
            label={tc.form.declarations[d]}
            value={!!declared[d]}
            onChange={(v) => setDeclared((x) => ({ ...x, [d]: v }))}
          />
        ))}
        {err('declarations')}
      </View>
      {!poster.termsAccepted ? (
        <View style={{ gap: 4 }}>
          <Toggle label={tc.form.terms} value={terms} onChange={setTerms} />
          {Object.values(tc.form.rules).map((r, i) => (
            <Text key={r} style={[styles.muted, { fontSize: 13 }]}>
              {`${i + 1}. ${r}`}
            </Text>
          ))}
          {err('terms')}
        </View>
      ) : null}
      <Notice text={tc.disclaimer} />
      <Button label={tc.form.submit} busy={busy} onPress={() => void submit()} />
    </ScrollView>
  );
}
