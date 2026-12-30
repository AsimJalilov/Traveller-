import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, type Destination } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { tipErrors, type MyTips } from '@/tips-api';
import {
  TIP_CATEGORIES,
  TIP_LANGUAGES,
  TITLE_MAX,
  countWords,
  tipCodeText,
  tipFieldErrorText,
  wordBand,
  wordCounterText,
  type TipFieldError,
} from '@/tips-core';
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

const bakuMonth = () => new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 7);

/** New tip, or edit with `?id=` (country and language stay). */
export default function NewTip() {
  const { t, locale } = useI18n();
  const tt = t.tips;
  const session = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ country?: string; id?: string }>();
  const editId = params.id;
  const [status, setStatus] = useState<MyTips | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [countries, setCountries] = useState<Destination[]>([]);
  const [country, setCountry] = useState(params.country ?? '');
  const [countryOpen, setCountryOpen] = useState(false);
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [language, setLanguage] = useState<string>(locale);
  const [own, setOwn] = useState(false);
  const [noData, setNoData] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<TipFieldError[]>([]);
  const [top, setTop] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [dirty, setDirty] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!session.me) return;
    session.tips.mine().then(setStatus, () => setLoadError(true));
    session.api.destinations(session.passport, locale, 'all').then(
      (r) => setCountries([...r.items].sort((a, b) => a.name.localeCompare(b.name, locale))),
      () => undefined,
    );
    if (editId)
      session.tips.get(editId).then(
        ({ tip }) => {
          setCountry(tip.countryCode);
          setCity(tip.city ?? '');
          setCategory(tip.category);
          setTitle(tip.title);
          setBody(tip.body);
          setYear(tip.visitedMonth.slice(0, 4));
          setMonth(tip.visitedMonth.slice(5, 7));
          setLanguage(tip.language);
        },
        () => setLoadError(true),
      );
  }, [session.me, session.tips, session.api, session.passport, locale, editId]);

  // Leaving with unsent text asks first (the text lives only in memory).
  const allowLeave = usePreventRemove(dirty, ({ repeat }) => {
    Alert.alert(tt.form.unsaved, '', [
      { text: tt.cancel, style: 'cancel' },
      {
        text: tt.form.leave,
        style: 'destructive',
        onPress: () => {
          setDirty(false);
          repeat();
        },
      },
    ]);
  });
  useEffect(() => {
    if (!busy) return setSlow(false);
    const x = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(x);
  }, [busy]);

  if (!session.me) return <SignInPrompt />;
  if (loadError)
    return <ErrorState message={tt.errors.loadError} onRetry={() => setLoadError(false)} />;
  if (!status) return <Loading />;
  const gate = editId ? (status.gate === 'published_limit' ? null : status.gate) : status.gate;
  if (gate === 'suspended')
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tt.gate.suspended} tone="error" />
      </View>
    );
  if (gate === 'phone_required')
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 12 }}>
          <Notice text={tt.gate.phone} />
          <Button
            label={t.mobile.tips.verifyOnWeb}
            onPress={() =>
              void Linking.openURL(
                session.webUrl(
                  `/buddy/verify?next=${encodeURIComponent(`/${locale}/tips/new`)}`,
                  locale,
                ),
              )
            }
          />
        </Card>
      </View>
    );
  if (gate === 'name_required')
    return (
      <View style={{ padding: 16 }}>
        <Card style={{ gap: 12 }}>
          <Notice text={tt.gate.name} />
          <Button label={tt.gate.nameCta} onPress={() => router.push('/profile')} />
        </Card>
      </View>
    );
  if (gate === 'published_limit')
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tt.gate.publishedLimit} tone="error" />
      </View>
    );

  const touch =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      setDirty(true);
      set(v);
    };
  const words = countWords(body);
  const err = (f: string) => {
    const e = errors.find((x) => x.field === f);
    return e ? (
      <Text style={{ color: colors.danger, fontWeight: '600' }}>
        {tipFieldErrorText(tt, e, country ? countryName(locale, country) : '')}
      </Text>
    ) : null;
  };
  const nowY = Number(bakuMonth().slice(0, 4));

  const submit = async () => {
    setBusy(true);
    setTop(null);
    setErrors([]);
    const visitedMonth = year && month ? `${year}-${month}` : '';
    try {
      const payload = {
        countryCode: country,
        city,
        category,
        title,
        body,
        visitedMonth,
        language,
        declarations: [own && 'ownExperience', noData && 'noPersonalData'].filter(
          (x): x is string => !!x,
        ),
        acceptTerms: terms || status.termsAccepted,
      };
      const r = editId
        ? await session.tips.edit(editId, payload)
        : await session.tips.create(payload);
      setDirty(false);
      allowLeave();
      router.replace({ pathname: '/tips/[id]', params: { id: r.tip.id } });
    } catch (e) {
      const list = tipErrors(e);
      if (list) {
        setErrors(list);
        setTop(`${editId ? tt.form.refusedEdit : tt.form.refusedTitle} ${tt.form.textKept}`);
      } else if (e instanceof ApiError && e.code === 'network') setTop(tt.form.offline);
      else if (e instanceof ApiError && e.code === 'terms_required')
        setErrors([{ field: 'terms', code: 'termsRequired' }]);
      else setTop(tipCodeText(tt, e instanceof ApiError ? e.code : 'network'));
      scroll.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setBusy(false);
    }
  };

  const band = wordBand(words);
  const counterColor =
    band === 'short'
      ? colors.muted
      : band === 'ok'
        ? colors.success
        : band === 'warn'
          ? colors.warnText
          : colors.danger;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ padding: 16, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.h1} accessibilityRole="header">
          {editId ? tt.form.editTitle : tt.form.title}
        </Text>
        {top ? <Notice text={top} tone="error" /> : null}
        <Text style={styles.muted}>{tt.form.autoCheck}</Text>

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{tt.form.country}</Text>
          {editId ? (
            <Text style={{ color: colors.text }}>{countryName(locale, country)}</Text>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => setCountryOpen((o) => !o)}
                style={[styles.input, { justifyContent: 'center' }]}
              >
                <Text style={{ color: country ? colors.text : colors.muted }}>
                  {country ? countryName(locale, country) : tt.form.countryPlaceholder}
                </Text>
              </Pressable>
              {countryOpen ? (
                <View style={{ maxHeight: 260 }}>
                  <ScrollView nestedScrollEnabled>
                    {countries.map((c) => (
                      <Pressable
                        key={c.code}
                        accessibilityRole="button"
                        onPress={() => {
                          touch(setCountry)(c.code);
                          setCountryOpen(false);
                        }}
                        style={{ minHeight: 44, justifyContent: 'center' }}
                      >
                        <Text style={{ color: colors.text }}>{`${c.flag} ${c.name}`}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </>
          )}
          {err('country')}
        </View>

        <View style={{ gap: 4 }}>
          <Text style={styles.label}>{`${tt.form.city} (${tt.form.cityOptional})`}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{tt.form.cityHint}</Text>
          <TextInput
            value={city}
            onChangeText={touch(setCity)}
            maxLength={60}
            accessibilityLabel={tt.form.city}
            style={styles.input}
          />
          {err('city')}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{tt.form.category}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TIP_CATEGORIES.map((c) => (
              <Chip
                radio
                key={c}
                label={tt.categories[c]}
                selected={category === c}
                onPress={() => touch(setCategory)(c)}
              />
            ))}
          </View>
          {err('category')}
        </View>

        <View style={{ gap: 4 }}>
          <Text style={styles.label}>{tt.form.titleField}</Text>
          <TextInput
            value={title}
            onChangeText={touch(setTitle)}
            maxLength={TITLE_MAX + 20}
            accessibilityLabel={tt.form.titleField}
            style={styles.input}
          />
          <Text style={[styles.muted, { fontSize: 13, textAlign: 'right' }]}>
            {format(tt.form.titleChars, { count: [...title].length })}
          </Text>
          {err('title')}
        </View>

        <View style={{ gap: 4 }}>
          <Text style={styles.label}>{tt.form.body}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{tt.form.bodyHint}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>{tt.form.prompts}</Text>
          <TextInput
            value={body}
            onChangeText={touch(setBody)}
            multiline
            accessibilityLabel={tt.form.body}
            accessibilityHint={wordCounterText(tt, words)}
            style={[styles.input, { minHeight: 260, paddingTop: 10, textAlignVertical: 'top' }]}
          />
          <Text style={{ color: counterColor, fontWeight: '600', textAlign: 'right' }}>
            {wordCounterText(tt, words)}
          </Text>
          {err('body')}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{tt.form.visitedMonth}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[nowY, nowY - 1, nowY - 2, nowY - 3].map((y) => (
              <Chip
                radio
                key={y}
                label={String(y)}
                selected={year === String(y)}
                onPress={() => touch(setYear)(String(y))}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
              <Chip
                radio
                key={m}
                label={(tt.months as Record<string, string>)[String(Number(m))] ?? m}
                selected={month === m}
                onPress={() => touch(setMonth)(m)}
              />
            ))}
          </View>
          {err('visitedMonth')}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>{tt.form.language}</Text>
          {editId ? (
            <Text style={{ color: colors.text }}>
              {(tt.languages as Record<string, string>)[language]}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TIP_LANGUAGES.map((l) => (
                <Chip
                  radio
                  key={l}
                  label={tt.languages[l]}
                  selected={language === l}
                  onPress={() => touch(setLanguage)(l)}
                />
              ))}
            </View>
          )}
          {err('language')}
        </View>

        {!editId ? (
          <View style={{ gap: 2 }}>
            <Text style={styles.label}>{tt.form.declarationsLegend}</Text>
            <Toggle label={tt.form.ownExperience} value={own} onChange={touch(setOwn)} />
            <Toggle label={tt.form.noPersonalData} value={noData} onChange={touch(setNoData)} />
            {err('declarations')}
          </View>
        ) : null}
        {!editId && !status.termsAccepted ? (
          <View style={{ gap: 4 }}>
            <Toggle label={tt.form.terms} value={terms} onChange={setTerms} />
            {[tt.form.rule1, tt.form.rule2, tt.form.rule3, tt.form.rule4, tt.form.rule5].map(
              (r, i) => (
                <Text key={r} style={[styles.muted, { fontSize: 13 }]}>{`${i + 1}. ${r}`}</Text>
              ),
            )}
            {err('terms')}
          </View>
        ) : null}
        <Notice text={tt.disclaimer} />
        <Button
          label={busy ? tt.form.checking : editId ? tt.form.publishEdit : tt.form.publish}
          busy={busy}
          onPress={() => void submit()}
        />
        {busy && slow ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {tt.form.checkingSlow}
          </Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
