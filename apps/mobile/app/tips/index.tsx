import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import type { Destination } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { TipCard } from '@/tip-card';
import type { Tip, TipList } from '@/tips-api';
import { SEARCH_MAX_CHARS, TIP_CATEGORIES, TIP_LANGUAGES, type TipSort } from '@/tips-core';
import { Button, Card, Chip, ErrorState, Loading, Notice, styles } from '@/ui';

/** Section list: search, country, category / city / language chips, sort, "Daha çox". */
export default function TipsScreen() {
  const { t, locale } = useI18n();
  const tt = t.tips;
  const session = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ country?: string; q?: string }>();
  const [country, setCountry] = useState<string | null>(
    params.country && /^[A-Z]{2}$/.test(params.country) ? params.country : null,
  );
  const [city, setCity] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [lang, setLang] = useState<string | null>(null);
  const [sort, setSort] = useState<TipSort | null>(null);
  const [q, setQ] = useState(params.q ?? '');
  const [query, setQuery] = useState(params.q ?? '');
  const [data, setData] = useState<TipList | null>(null);
  const [items, setItems] = useState<Tip[]>([]);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [picker, setPicker] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [countries, setCountries] = useState<Destination[]>([]);
  const [filter, setFilter] = useState('');

  const effectiveSort: TipSort =
    sort === 'relevance' && !query ? 'helpful' : (sort ?? (query ? 'relevance' : 'helpful'));
  const listQuery = useMemo(
    () => ({
      country: country ?? undefined,
      city: city ?? undefined,
      category: category ?? undefined,
      lang: lang ?? undefined,
      q: query || undefined,
      sort: effectiveSort,
      locale,
    }),
    [country, city, category, lang, query, effectiveSort, locale],
  );

  const load = useCallback(async () => {
    setError(false);
    try {
      const r = await session.tips.list(listQuery);
      setData(r);
      setItems(r.items);
    } catch {
      setError(true);
    }
  }, [session.tips, listQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!picker || countries.length) return;
    session.api.destinations(session.passport, locale, 'all').then(
      (r) => setCountries([...r.items].sort((a, b) => a.name.localeCompare(b.name, locale))),
      () => undefined,
    );
  }, [picker, countries.length, session.api, session.passport, locale]);

  const loadMore = async () => {
    if (!data?.nextCursor) return;
    setMore(true);
    try {
      const r = await session.tips.list({ ...listQuery, cursor: data.nextCursor });
      setItems((xs) => [...xs, ...r.items.filter((i) => !xs.some((x) => x.id === i.id))]);
      setData((d) => (d ? { ...d, nextCursor: r.nextCursor } : r));
    } catch {
      setError(true);
    } finally {
      setMore(false);
    }
  };

  if (session.config && session.config.travelTipsEnabled === false)
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tt.errors.gone} />
      </View>
    );
  if (error && !data)
    return <ErrorState message={tt.errors.loadError} onRetry={() => void load()} />;

  const newTip = () =>
    session.me
      ? router.push({ pathname: '/tips/new', params: country ? { country } : {} })
      : router.push('/sign-in');
  const row = (children: React.ReactNode, label: string) => (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {children}
    </View>
  );
  const filtered = !!(query || category || city || lang || country);
  const activeFilters = [category, city, lang, country, sort].filter(Boolean).length;

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {country ? format(tt.countryTitle, { country: countryName(locale, country) }) : tt.title}
      </Text>
      <Text style={styles.muted}>{tt.intro}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={
            country
              ? format(tt.search.placeholderCountry, { country: countryName(locale, country) })
              : tt.search.placeholder
          }
          placeholderTextColor={colors.muted}
          accessibilityLabel={t.mobile.tips.searchLabel}
          returnKeyType="search"
          onSubmitEditing={() => setQuery(q.trim())}
          maxLength={SEARCH_MAX_CHARS}
          style={[styles.input, { flex: 1 }]}
        />
        {q ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tt.search.clear}
            onPress={() => {
              setQ('');
              setQuery('');
            }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 18, color: colors.muted }}>{'✕'}</Text>
          </Pressable>
        ) : null}
      </View>
      <Button label={tt.search.submit} kind="tinted" onPress={() => setQuery(q.trim())} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={activeFilters ? `${tt.filters.title} · ${activeFilters}` : tt.filters.title}
            kind="tinted"
            onPress={() => setFiltersOpen(true)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={tt.write} onPress={newTip} />
        </View>
      </View>
      {data ? (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {query
            ? plural(locale, tt.search.resultCount, data.total, { q: query })
            : plural(locale, tt.count, data.total)}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        renderItem={({ item }) => (
          <TipCard
            tip={item}
            onPress={() =>
              router.push({
                pathname: '/tips/[id]',
                params: { id: item.id, ...(query ? { q: query } : {}) },
              })
            }
          />
        )}
        ListEmptyComponent={
          !data ? (
            <Loading />
          ) : (
            <Card style={{ gap: 10 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>
                {query
                  ? format(tt.empty.noResults, { q: query })
                  : filtered && !country
                    ? tt.empty.noFilterResults
                    : country
                      ? tt.empty.country
                      : tt.empty.all}
              </Text>
              {query ? <Text style={styles.muted}>{tt.empty.searchHint}</Text> : null}
              {filtered ? (
                <Button
                  label={tt.filters.clear}
                  kind="secondary"
                  onPress={() => {
                    setQ('');
                    setQuery('');
                    setCategory(null);
                    setCity(null);
                    setLang(null);
                    setSort(null);
                  }}
                />
              ) : (
                <Button label={tt.empty.first} onPress={newTip} />
              )}
            </Card>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 12 }}>
            {data?.nextCursor ? (
              <Button
                label={tt.loadMore}
                kind="secondary"
                busy={more}
                onPress={() => void loadMore()}
              />
            ) : null}
            <Notice text={tt.disclaimer} />
          </View>
        }
      />
      <Modal
        visible={filtersOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 16,
            }}
          >
            <Text
              style={[textStyle.headline, { color: semantic.label }]}
              accessibilityRole="header"
            >
              {tt.filters.title}
            </Text>
            <Button label={tt.filters.apply} kind="plain" onPress={() => setFiltersOpen(false)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 16 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.mobile.tips.country}: ${country ? countryName(locale, country) : tt.filters.allCountries}`}
              onPress={() => {
                setFiltersOpen(false);
                setPicker(true);
              }}
              style={[styles.input, { justifyContent: 'center' }]}
            >
              <Text style={{ color: colors.text }}>
                {`${t.mobile.tips.country}: ${country ? countryName(locale, country) : tt.filters.allCountries}`}
              </Text>
            </Pressable>
            {row(
              <>
                <Chip
                  radio
                  label={tt.filters.allCategories}
                  selected={!category}
                  onPress={() => setCategory(null)}
                />
                {TIP_CATEGORIES.map((c) => (
                  <Chip
                    radio
                    key={c}
                    label={tt.categories[c]}
                    selected={category === c}
                    onPress={() => setCategory(c)}
                  />
                ))}
              </>,
              tt.categoriesLabel,
            )}
            {country && data?.cities && data.cities.length > 0
              ? row(
                  <>
                    <Chip
                      radio
                      label={tt.filters.allCities}
                      selected={!city}
                      onPress={() => setCity(null)}
                    />
                    {data.cities.map((c) => (
                      <Chip
                        radio
                        key={c.key}
                        label={`${c.label} · ${c.count}`}
                        selected={city === c.key}
                        onPress={() => setCity(c.key)}
                      />
                    ))}
                  </>,
                  tt.citiesLabel,
                )
              : null}
            {row(
              <>
                <Chip
                  radio
                  label={tt.filters.allLanguages}
                  selected={!lang}
                  onPress={() => setLang(null)}
                />
                {TIP_LANGUAGES.map((l) => (
                  <Chip
                    radio
                    key={l}
                    label={tt.languages[l]}
                    selected={lang === l}
                    onPress={() => setLang(l)}
                  />
                ))}
              </>,
              tt.languagesLabel,
            )}
            {row(
              (query
                ? (['relevance', 'helpful', 'new'] as const)
                : (['helpful', 'new'] as const)
              ).map((s) => (
                <Chip
                  radio
                  key={s}
                  label={tt.sort[s]}
                  selected={effectiveSort === s}
                  onPress={() => setSort(s)}
                />
              )),
              t.mobile.tips.sort,
            )}
            {filtered ? (
              <Button
                label={tt.filters.clear}
                kind="plain"
                onPress={() => {
                  setCategory(null);
                  setCity(null);
                  setLang(null);
                  setCountry(null);
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={picker} animationType="slide" onRequestClose={() => setPicker(false)}>
        <View style={{ flex: 1, padding: 16, gap: 12, backgroundColor: colors.bg }}>
          <Text style={styles.h1} accessibilityRole="header">
            {t.mobile.tips.chooseCountry}
          </Text>
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder={t.mobile.tips.chooseCountry}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t.mobile.tips.chooseCountry}
            style={styles.input}
          />
          <FlatList
            data={[
              { code: '', name: tt.filters.allCountries },
              ...countries
                .filter((c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()))
                .map((c) => ({ code: c.code, name: `${c.flag} ${c.name}` })),
            ]}
            keyExtractor={(c) => c.code || 'all'}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCountry(item.code || null);
                  setCity(null);
                  setPicker(false);
                }}
                style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
              >
                <Text style={{ color: colors.text, fontSize: 16 }}>{item.name}</Text>
              </Pressable>
            )}
          />
          <Button label={tt.cancel} kind="secondary" onPress={() => setPicker(false)} />
        </View>
      </Modal>
    </>
  );
}
