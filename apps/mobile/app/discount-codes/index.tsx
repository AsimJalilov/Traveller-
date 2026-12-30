import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { DiscountCodeCard } from '@/discount-code-card';
import {
  DISCOUNT_CATEGORIES,
  DISCOUNT_SORTS,
  type DiscountCategory,
  type DiscountCode,
  type DiscountList,
  type DiscountSort,
} from '@/discount-codes-api';
import { useI18n } from '@/i18n';
import { format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, styles } from '@/ui';

export default function DiscountCodes() {
  const { t, locale } = useI18n();
  const tc = t.discountCodes;
  const session = useSession();
  const router = useRouter();
  const [category, setCategory] = useState<DiscountCategory | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [sort, setSort] = useState<DiscountSort>('best');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<DiscountList | null>(null);
  const [items, setItems] = useState<DiscountCode[]>([]);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const x = setTimeout(() => setQuery(q.trim()), 400);
    return () => clearTimeout(x);
  }, [q]);

  const load = useCallback(async () => {
    setError(false);
    try {
      const r = await session.discountCodes.list({
        category: category ?? undefined,
        brand: category ? (brand ?? undefined) : undefined,
        q: query || undefined,
        sort,
      });
      setData(r);
      setItems(r.items);
    } catch {
      setError(true);
    }
  }, [session.discountCodes, category, brand, query, sort]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const loadMore = async () => {
    if (!data?.nextCursor) return;
    setMore(true);
    try {
      const r = await session.discountCodes.list({
        category: category ?? undefined,
        brand: category ? (brand ?? undefined) : undefined,
        q: query || undefined,
        sort,
        cursor: data.nextCursor,
      });
      setItems((xs) => [...xs, ...r.items.filter((i) => !xs.some((x) => x.id === i.id))]);
      setData((d) => (d ? { ...d, nextCursor: r.nextCursor } : r));
    } catch {
      setError(true);
    } finally {
      setMore(false);
    }
  };

  if (session.config && session.config.discountCodesEnabled === false)
    return (
      <View style={{ padding: 16 }}>
        <Notice text={tc.errors.gone} />
      </View>
    );
  if (error && !data)
    return <ErrorState message={tc.errors.loadError} onRetry={() => void load()} />;

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {tc.title}
      </Text>
      <Text style={styles.muted}>{tc.subtitle}</Text>
      {!session.me ? (
        <Text style={[styles.muted, { fontSize: 13 }]}>{tc.signedOutHint}</Text>
      ) : null}
      <Button
        label={tc.share}
        onPress={() =>
          session.me
            ? router.push({ pathname: '/discount-codes/new', params: category ? { category } : {} })
            : router.push('/sign-in')
        }
      />
      {session.me ? (
        <Button
          label={tc.mine}
          kind="secondary"
          onPress={() => router.push('/discount-codes/mine')}
        />
      ) : null}
      <Notice text={tc.disclaimer} />
      <View
        accessibilityLabel={tc.categoriesLabel}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        <Chip
          radio
          label={tc.categories.all}
          selected={!category}
          onPress={() => {
            setCategory(null);
            setBrand(null);
          }}
        />
        {DISCOUNT_CATEGORIES.map((c) => (
          <Chip
            radio
            key={c}
            label={tc.categories[c]}
            selected={category === c}
            onPress={() => {
              setCategory(c);
              setBrand(null);
            }}
          />
        ))}
      </View>
      {category && data?.brands && data.brands.length >= 2 ? (
        <View
          accessibilityLabel={tc.brandsLabel}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        >
          <Chip radio label={tc.allBrands} selected={!brand} onPress={() => setBrand(null)} />
          {data.brands.map((b) => (
            <Chip
              radio
              key={b.key}
              label={`${b.label} · ${b.count}`}
              selected={brand === b.key}
              onPress={() => setBrand(b.key)}
            />
          ))}
        </View>
      ) : null}
      <Text style={styles.label}>{tc.searchLabel}</Text>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={tc.searchPlaceholder}
        placeholderTextColor={colors.muted}
        accessibilityLabel={tc.searchLabel}
        returnKeyType="search"
        onSubmitEditing={() => setQuery(q.trim())}
        maxLength={80}
        style={styles.input}
      />
      <View
        accessibilityLabel={tc.sortLabel}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        {DISCOUNT_SORTS.map((s) => (
          <Chip
            radio
            key={s}
            label={t.mobile.discountCodes.sortShort[s]}
            selected={sort === s}
            onPress={() => setSort(s)}
          />
        ))}
      </View>
      {data ? (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {plural(locale, tc.resultCount, data.total)}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <DiscountCodeCard
          code={item}
          onGone={(id) => setItems((xs) => xs.filter((x) => x.id !== id))}
        />
      )}
      ListEmptyComponent={
        !data ? (
          <Loading />
        ) : (
          <Card style={{ gap: 10 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>
              {query
                ? tc.empty.noResults
                : brand
                  ? format(tc.empty.brand, {
                      brand: data.brands?.find((b) => b.key === brand)?.label ?? brand,
                    })
                  : tc.empty.category}
            </Text>
            <Text style={styles.muted}>{query ? tc.empty.noResultsHint : tc.empty.hint}</Text>
          </Card>
        )
      }
      ListFooterComponent={
        data?.nextCursor ? (
          <Button
            label={tc.loadMore}
            kind="secondary"
            busy={more}
            onPress={() => void loadMore()}
          />
        ) : undefined
      }
    />
  );
}
