import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, filterGuideFields, type VisaGuideResult } from '@/api-core';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, styles } from '@/ui';
import { SampleBlock } from '@/visa-guide-ui';

/** Field-by-field form guide: section chips, search, expand/collapse, fictional samples. */
export default function VisaFormGuideScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const g = t.visaGuide;
  const session = useSession();
  const [data, setData] = useState<VisaGuideResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<number>>(new Set());
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<number, number>>({});
  const listY = useRef(0);
  const headerH = useRef(0);
  const [current, setCurrent] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await session.guide.guide(slug, locale, session.passport));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.guide, session.passport, slug, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const form = data?.form ?? null;
  const indexed = useMemo(() => (form?.fields ?? []).map((f, i) => ({ ...f, i })), [form]);
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;
  if (!form) return <ErrorState message={g.preparing} onRetry={() => void load()} />;

  const visible = filterGuideFields(indexed, query);
  const allOpen = visible.length > 0 && visible.every((f) => open.has(f.i));
  const sectionAt = new Map(form.sections.map((s, n) => [s.index, n]));

  return (
    <ScrollView
      ref={scroll}
      stickyHeaderIndices={[1]}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <Stack.Screen options={{ title: format(g.form.title, { form: form.name }) }} />
      <View style={{ padding: 16, gap: 10 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {format(g.form.title, { form: form.name })}
        </Text>
        {form.illustrative ? <Notice text={g.illustrative} /> : null}
        {form.intro ? <Text style={styles.muted}>{form.intro}</Text> : null}
        <Text style={styles.muted}>{g.samplePerson}</Text>
        <Text style={styles.muted}>{g.form.noCopy}</Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>{g.disclaimer}</Text>
        {form.officialFormUrl ? (
          <Button
            kind="secondary"
            label={g.officialForm}
            onPress={() => void Linking.openURL(form.officialFormUrl ?? '')}
          />
        ) : null}
      </View>

      <View
        onLayout={(e) => {
          headerH.current = e.nativeEvent.layout.height;
        }}
        style={{ backgroundColor: colors.bg, paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={g.form.sectionsLabel}
        >
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {form.sections.map((s, n) => (
              <Chip
                key={s.index}
                label={`${n + 1}. ${s.title}`}
                selected={current === n}
                onPress={() => {
                  setCurrent(n);
                  setQuery('');
                  scroll.current?.scrollTo({
                    y: Math.max(
                      0,
                      listY.current + (offsets.current[s.index] ?? 0) - headerH.current,
                    ),
                    animated: true,
                  });
                }}
              />
            ))}
          </View>
        </ScrollView>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={g.form.searchPlaceholder}
          accessibilityLabel={g.form.searchLabel}
          style={[styles.input, { minHeight: 44 }]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(allOpen ? new Set() : new Set(visible.map((f) => f.i)))}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.brand, fontWeight: '600' }}>
            {allOpen ? g.form.collapseAll : g.form.expandAll}
          </Text>
        </Pressable>
      </View>

      <View
        onLayout={(e) => {
          listY.current = e.nativeEvent.layout.y;
        }}
        style={{ paddingHorizontal: 16, gap: 8 }}
      >
        {visible.length === 0 ? <Text style={styles.muted}>{g.form.noField}</Text> : null}
        {visible.map((f) => {
          const sec = sectionAt.get(f.i);
          const isOpen = open.has(f.i);
          return (
            <View
              key={f.i}
              onLayout={(e) => {
                if (sec !== undefined) offsets.current[f.i] = e.nativeEvent.layout.y;
              }}
              style={{ gap: 8 }}
            >
              {sec !== undefined && form.sections[sec] ? (
                <Text
                  accessibilityRole="header"
                  style={{ fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 8 }}
                >
                  {`${sec + 1}. ${form.sections[sec]?.title ?? ''}`}
                </Text>
              ) : null}
              <Card style={{ gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => {
                    const next = new Set(open);
                    if (isOpen) next.delete(f.i);
                    else next.add(f.i);
                    setOpen(next);
                  }}
                  style={{ minHeight: 44, gap: 2 }}
                >
                  <Text style={{ fontFamily: 'monospace', fontSize: 12, color: colors.muted }}>
                    {format(g.form.fieldRef, { ref: f.fieldRef })}
                  </Text>
                  <Text style={{ fontWeight: '600', color: colors.text }}>{f.officialLabel}</Text>
                  {!isOpen ? (
                    <Text numberOfLines={1} style={styles.muted}>
                      {f.meaning}
                    </Text>
                  ) : null}
                </Pressable>
                {isOpen ? (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.label}>{g.form.meaning}</Text>
                    <Text style={{ color: colors.text }}>{f.meaning}</Text>
                    <Text style={styles.label}>{g.form.whatToWrite}</Text>
                    <Text style={{ color: colors.text }}>{f.whatToWrite}</Text>
                    {f.sampleValue ? (
                      <SampleBlock label={g.sampleLabel} value={f.sampleValue} />
                    ) : null}
                    {f.tip ? (
                      <>
                        <Text style={styles.label}>{g.form.tip}</Text>
                        <Text style={styles.muted}>{f.tip}</Text>
                      </>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            </View>
          );
        })}
        <Button
          kind="secondary"
          label={g.form.backToTop}
          onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })}
        />
      </View>
    </ScrollView>
  );
}
