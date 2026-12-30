import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, FARE_CALENDAR_NIGHTS, errorMessageKey } from '@/api-core';
import type { BestTimeQuery, BestTimeResult, Confidence } from '@/best-time-api';
import { useI18n } from '@/i18n';
import { format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, themed } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, styles } from '@/ui';

const STYLES = ['budget', 'standard', 'comfort'] as const;
const CONF_ICON: Record<
  Confidence,
  'shield-checkmark' | 'ellipse' | 'alert-circle' | 'remove-circle'
> = {
  good: 'shield-checkmark',
  medium: 'ellipse',
  low: 'alert-circle',
  none: 'remove-circle',
};

interface Turn {
  q: string;
  state: 'pending' | 'answered' | 'unknown' | 'error';
  text: string;
  months: string[];
}

function ConfidenceLine({ level, text }: { level: Confidence; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={CONF_ICON[level]} size={14} color={colors.muted} />
      <Text style={{ color: colors.muted, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

/**
 * "Ən ucuz vaxt": 12 months for one route ranked by our own cached prices, season tiles and
 * the AI explanation with up to 3 visible follow-up questions. Signed-in only.
 */
export default function BestTimeScreen() {
  const params = useLocalSearchParams<{
    to?: string;
    from?: string;
    nights?: string;
    travellers?: string;
    style?: string;
  }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const b = t.bestTime;
  const a = t.advisor;
  const signedIn = session.me !== null;
  const initialNights = Number(params.nights);
  const [nights, setNights] = useState(
    FARE_CALENDAR_NIGHTS.includes(initialNights) ? initialNights : 7,
  );
  const [travellers, setTravellers] = useState(
    Math.min(6, Math.max(1, Number(params.travellers) || 1)),
  );
  const [style, setStyle] = useState<string>(
    (STYLES as readonly string[]).includes(params.style ?? '')
      ? (params.style as string)
      : 'budget',
  );
  const query: BestTimeQuery = useMemo(
    () => ({
      to: params.to ?? '',
      from: params.from || session.me?.homeAirport || undefined,
      nights,
      travellers,
      style,
    }),
    [params.to, params.from, session.me?.homeAirport, nights, travellers, style],
  );
  const [data, setData] = useState<BestTimeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [explain, setExplain] = useState<{ text: string; fallback: boolean } | 'error' | null>(
    null,
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asked, setAsked] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [left, setLeft] = useState(0);
  const [blocked, setBlocked] = useState<'limit' | 'global' | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const busy = turns.some((x) => x.state === 'pending');

  const load = useCallback(async () => {
    if (!signedIn || !query.to) return;
    setError(null);
    setData(null);
    setExplain(null);
    setTurns([]);
    setAsked([]);
    try {
      const r = await session.bestTime.outlook(query, locale);
      setData(r);
      setLeft(r.advisor.left);
      setBlocked(r.advisor.left <= 0 ? 'limit' : null);
      session.bestTime
        .explain(query, locale)
        .then((e) => setExplain({ text: e.text, fallback: e.fallback }))
        .catch(() => setExplain('error'));
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) setError(b.error.invalid);
      else if (errorMessageKey(e) === 'rateLimited') setError(b.error.rateLimited);
      else if (e instanceof ApiError && e.status !== 0) setError(b.error.provider);
      else setError(t.mobile.common.networkError);
    }
  }, [signedIn, query, locale, session.bestTime, b, t]);

  useEffect(() => {
    void load();
  }, [load, session.me?.currency]);

  const send = async (question: string, suggestion?: string) => {
    const q = question.trim();
    if (q.length < 3) return setHint(a.error.tooShort);
    if (q.length > 300) return setHint(a.error.tooLong);
    setHint(null);
    const history = turns
      .filter((x) => x.state === 'answered' || x.state === 'unknown')
      .slice(-3)
      .map((x) => ({ q: x.q, a: x.state === 'answered' ? x.text : a.unknown }));
    const idx = turns.length;
    setTurns((p) => [...p, { q, state: 'pending', text: '', months: [] }]);
    const patch = (v: Partial<Turn>) =>
      setTurns((p) => p.map((x, i) => (i === idx ? { ...x, ...v } : x)));
    try {
      const r = await session.bestTime.ask(query, locale, q, history);
      patch({ state: r.status, text: r.text, months: r.months });
      setLeft(r.remaining);
      if (r.remaining <= 0) setBlocked('limit');
      if (suggestion) setAsked((s) => [...s, suggestion]);
      else setText('');
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'limit' || code === 'limit_global') {
        setTurns((p) => p.filter((_, i) => i !== idx));
        setBlocked(code === 'limit' ? 'limit' : 'global');
        if (code === 'limit') setLeft(0);
      } else if (code === 'too_fast' || code === 'too_short' || code === 'too_long') {
        setTurns((p) => p.filter((_, i) => i !== idx));
        setHint(
          code === 'too_fast'
            ? a.error.tooFast
            : code === 'too_long'
              ? a.error.tooLong
              : a.error.tooShort,
        );
      } else patch({ state: 'error' });
    }
  };

  if (!signedIn)
    return (
      <View style={{ padding: 16 }}>
        <Stack.Screen options={{ title: b.title }} />
        <Card style={{ gap: 12 }}>
          <Text style={{ color: colors.text, fontWeight: '600', lineHeight: 22 }}>
            {b.signIn.body}
          </Text>
          <Button
            label={b.signIn.cta}
            kind="secondary"
            onPress={() =>
              router.push({
                pathname: '/sign-in',
                params: {
                  next: `/best-time?${new URLSearchParams({
                    to: params.to ?? '',
                    nights: String(nights),
                    travellers: String(travellers),
                    style,
                  })}`,
                },
              })
            }
          />
        </Card>
      </View>
    );

  if (session.config?.bestTimeEnabled === false || !query.to)
    return (
      <View style={{ padding: 16 }}>
        <Stack.Screen options={{ title: b.title }} />
        <Card style={{ gap: 12 }}>
          <Text style={styles.muted}>{b.error.invalid}</Text>
          <Button label={t.calendar.goSearch} onPress={() => router.push('/search')} />
        </Card>
      </View>
    );

  const controls = (
    <Card style={{ gap: 12 }}>
      <Text style={{ fontWeight: '600', color: colors.text }}>{b.nights}</Text>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        {FARE_CALENDAR_NIGHTS.map((n) => (
          <Chip
            key={n}
            radio
            label={plural(locale, t.calendar.nightsCount, n)}
            selected={n === nights}
            onPress={() => setNights(n)}
          />
        ))}
      </View>
      <Text style={{ fontWeight: '600', color: colors.text }}>{b.travellers}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={b.travellersLess}
          disabled={travellers <= 1}
          onPress={() => setTravellers((v) => Math.max(1, v - 1))}
          style={stepper}
        >
          <Ionicons
            name="remove"
            size={20}
            color={travellers <= 1 ? colors.border : colors.brand}
          />
        </Pressable>
        <Text
          style={{
            fontSize: 17,
            fontWeight: '700',
            color: colors.text,
            minWidth: 24,
            textAlign: 'center',
          }}
        >
          {travellers}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={b.travellersMore}
          disabled={travellers >= 6}
          onPress={() => setTravellers((v) => Math.min(6, v + 1))}
          style={stepper}
        >
          <Ionicons name="add" size={20} color={travellers >= 6 ? colors.border : colors.brand} />
        </Pressable>
      </View>
      <Text style={{ fontWeight: '600', color: colors.text }}>{b.style.label}</Text>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        {STYLES.map((s) => (
          <Chip
            key={s}
            radio
            label={b.style[s]}
            selected={s === style}
            onPress={() => setStyle(s)}
          />
        ))}
      </View>
    </Card>
  );

  const v = data?.view;
  const h = v?.headline;
  const monthLabel = (m: string) => data?.months.find((x) => x.month === m)?.view.label ?? m;
  const suggestions = (Object.keys(a.suggest) as (keyof typeof a.suggest)[]).filter(
    (k) => !asked.includes(k) && (k !== 'holiday' || v?.hasHoliday),
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <Stack.Screen options={{ title: b.title }} />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 6 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {v?.title ?? b.title}
          </Text>
          {v ? <Text style={styles.muted}>{v.subtitle}</Text> : null}
          {data?.isMock ? <Notice text={b.demo} /> : null}
        </View>
        {controls}
        {error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !data || !v || !h ? (
          <Loading />
        ) : (
          <>
            <Card style={{ gap: 8, borderLeftWidth: 4, borderLeftColor: colors.brandSoft }}>
              <Text
                style={{ fontSize: 20, fontWeight: '800', color: colors.text }}
                accessibilityRole="header"
              >
                {h.title}
              </Text>
              {h.kind === 'ok' ? (
                <>
                  {h.seasonLine ? <Text style={styles.muted}>{h.seasonLine}</Text> : null}
                  <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text }}>
                    {h.big}
                  </Text>
                  <Text style={styles.muted}>{h.small}</Text>
                  <ConfidenceLine level={h.confidence} text={h.confidenceFull} />
                  <Button
                    label={h.openText}
                    onPress={() =>
                      router.push({
                        pathname: '/calendar',
                        params: {
                          origin: data.query.from,
                          destination: data.query.to,
                          month: data.winner?.month ?? '',
                          nights: String(data.query.nights),
                        },
                      })
                    }
                  />
                </>
              ) : h.kind === 'thin' ? (
                <Text style={styles.muted}>{h.body}</Text>
              ) : null}
              <Text style={styles.muted}>{v.included}</Text>
              {v.notIncluded.map((x) => (
                <Text key={x} style={styles.muted}>
                  {'ⓘ '}
                  {x}
                </Text>
              ))}
            </Card>

            <View style={{ gap: 8 }}>
              <Text style={h2} accessibilityRole="header">
                {b.seasonsTitle}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {v.seasons.map((s) => (
                  <Card key={s.season} style={{ width: '48%', gap: 4 }}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{s.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{s.monthsText}</Text>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>
                      {s.typicalText ?? '—'}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>
                      {s.rankText ?? b.season.thin}
                    </Text>
                  </Card>
                ))}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={h2} accessibilityRole="header">
                {b.monthsTitle}
              </Text>
              <Card style={{ gap: 4 }}>
                {data.months.map(({ month, view: m }) => {
                  const expanded = open === month;
                  return (
                    <View key={month}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={m.a11y}
                        accessibilityState={{ expanded }}
                        onPress={() => setOpen(expanded ? null : month)}
                        style={{ minHeight: 44, paddingVertical: 8, gap: 4 }}
                      >
                        <View
                          style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}
                        >
                          <Text style={{ fontWeight: '600', color: colors.text, flexShrink: 1 }}>
                            {m.rank !== null && m.rank <= 3
                              ? `${m.rank === 1 ? '★ ' : ''}${m.rank} · `
                              : ''}
                            {m.label}
                          </Text>
                          <Text style={{ fontWeight: '700', color: colors.text }}>
                            {m.typicalText ?? '—'}
                          </Text>
                        </View>
                        <View style={{ height: 10, backgroundColor: colors.bg, borderRadius: 4 }}>
                          {m.barPercent > 0 ? (
                            <View
                              style={{
                                width: `${m.barPercent}%`,
                                height: 10,
                                borderRadius: 4,
                                backgroundColor: colors.brand,
                                opacity: m.visaLate ? 0.45 : 1,
                              }}
                            />
                          ) : null}
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                          <Text style={{ color: colors.muted, fontSize: 13 }}>
                            {m.fromText ?? (m.failed ? b.monthFailed : b.noData)}
                          </Text>
                          <ConfidenceLine level={m.confidence} text={m.confidenceWord} />
                          {m.tieText ? (
                            <Text style={{ color: colors.muted, fontSize: 13 }}>{m.tieText}</Text>
                          ) : null}
                        </View>
                        {m.holidays.map((x) => (
                          <Text key={x.id} style={{ color: colors.muted, fontSize: 13 }}>
                            {'🎉 '}
                            {x.line}
                          </Text>
                        ))}
                        {m.visaLate ? (
                          <Text style={{ color: colors.warnText, fontSize: 13 }}>
                            {'⚠ '}
                            {b.visaLeadWarn}
                          </Text>
                        ) : null}
                      </Pressable>
                      {expanded ? (
                        <View
                          style={{
                            backgroundColor: colors.bg,
                            borderRadius: 12,
                            padding: 10,
                            gap: 6,
                            marginBottom: 6,
                          }}
                        >
                          {m.breakdown.map((x) => (
                            <Text key={x} style={{ color: colors.text }}>
                              {x}
                            </Text>
                          ))}
                          <Text style={{ color: colors.muted, fontSize: 12 }}>
                            {m.pricedDaysText}
                          </Text>
                          {m.fromText ? (
                            <Button
                              kind="secondary"
                              label={b.actions.calendar}
                              onPress={() =>
                                router.push({
                                  pathname: '/calendar',
                                  params: {
                                    origin: data.query.from,
                                    destination: data.query.to,
                                    month,
                                    nights: String(data.query.nights),
                                  },
                                })
                              }
                            />
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </Card>
              {v.alertHistory ? <Text style={styles.muted}>{v.alertHistory}</Text> : null}
              {v.visa ? <Notice text={v.visa.block} /> : null}
              <Text style={styles.muted}>{b.disclaimer}</Text>
            </View>

            <Card style={{ gap: 10 }}>
              <Text style={h2} accessibilityRole="header">
                {`✨ ${a.label} · ${a.provider}`}
              </Text>
              <View accessibilityLiveRegion="polite">
                {explain === null ? (
                  <Text style={styles.muted}>{a.loading}</Text>
                ) : explain === 'error' ? (
                  <Text style={styles.muted}>{a.error.unavailable}</Text>
                ) : (
                  <>
                    <Text style={{ color: colors.text, lineHeight: 22 }}>{explain.text}</Text>
                    {explain.fallback ? (
                      <Text style={{ color: colors.muted, fontSize: 12 }}>{a.fallbackNote}</Text>
                    ) : null}
                  </>
                )}
              </View>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{a.source}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{a.disclaimer}</Text>

              {turns.slice(-3).map((x, i) => (
                <View key={`${i}-${x.q}`} style={{ gap: 6 }} accessibilityLiveRegion="polite">
                  <Text
                    accessibilityLabel={`${a.you}: ${x.q}`}
                    style={{
                      alignSelf: 'flex-end',
                      backgroundColor: colors.brand,
                      color: colors.onFill,
                      padding: 10,
                      borderRadius: 12,
                      maxWidth: '85%',
                    }}
                  >
                    {x.q}
                  </Text>
                  {x.state === 'pending' ? (
                    <Text style={styles.muted}>{a.answering}</Text>
                  ) : x.state === 'error' ? (
                    <Notice tone="error" text={a.error.unavailable} />
                  ) : (
                    <View
                      style={{ backgroundColor: colors.bg, padding: 10, borderRadius: 12, gap: 6 }}
                    >
                      <Text style={{ color: colors.text, lineHeight: 21 }}>
                        {x.state === 'answered' ? x.text : a.unknown}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {x.months.map((m) => (
                          <Chip
                            key={m}
                            label={format(a.monthLink, { month: monthLabel(m) })}
                            selected={false}
                            onPress={() => setOpen(m)}
                          />
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              ))}

              {blocked ? (
                <Notice
                  text={
                    blocked === 'global'
                      ? a.error.global
                      : format(a.error.limit, { limit: data.advisor.limit, time: '—' })
                  }
                />
              ) : (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {suggestions.map((k) => (
                      <Chip
                        key={k}
                        label={a.suggest[k]}
                        selected={false}
                        onPress={() => !busy && void send(a.suggest[k], k)}
                      />
                    ))}
                  </View>
                  <TextInput
                    value={text}
                    onChangeText={(s) => {
                      setText(s);
                      setHint(null);
                    }}
                    maxLength={300}
                    multiline
                    placeholder={a.placeholder}
                    accessibilityLabel={a.inputLabel}
                    style={{
                      minHeight: 44,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 12,
                      padding: 10,
                      color: colors.text,
                      backgroundColor: colors.card,
                    }}
                  />
                  {hint ? <Text style={{ color: colors.danger, fontSize: 13 }}>{hint}</Text> : null}
                  <Button
                    label={a.send}
                    busy={busy}
                    disabled={busy || text.trim().length < 3}
                    onPress={() => void send(text)}
                  />
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {left === 1
                      ? a.remainingOne
                      : format(a.remaining, { left, limit: data.advisor.limit })}
                    {' · '}
                    {a.freeExplain}
                  </Text>
                </>
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const stepper = themed(() => ({
  minWidth: 44,
  minHeight: 44,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: colors.border,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
}));

const h2 = themed(() => ({ fontSize: 18, fontWeight: '700' as const, color: colors.text }));
