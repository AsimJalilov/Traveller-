import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from './themed-text';
import { useI18n } from './i18n';
import { format, plural } from './i18n-core';
import { useSession } from './session';
import { colors } from './theme';
import { TipCard } from './tip-card';
import type { TipList } from './tips-api';
import { Button, Card, Loading, styles } from './ui';

/** "Səyyah məsləhətləri" on the country screen: count, top 3, see all, write. */
export function CountryTips({ countryCode }: { countryCode: string }) {
  const { t, locale } = useI18n();
  const tt = t.tips;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<TipList | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    session.tips
      .list({ country: countryCode, sort: 'helpful', locale })
      .then(setData, () => setError(true));
  }, [session.tips, countryCode, locale]);
  useEffect(load, [load]);
  if (session.config?.travelTipsEnabled === false) return null;
  const write = () =>
    session.me
      ? router.push({ pathname: '/tips/new', params: { country: countryCode } })
      : router.push('/sign-in');
  return (
    <Card style={{ gap: 12 }}>
      <View>
        <Text
          style={{ fontSize: 17, fontWeight: '700', color: colors.text }}
          accessibilityRole="header"
        >
          {tt.title}
        </Text>
        <Text style={[styles.muted, { fontSize: 13 }]}>
          {tt.blockNote}
          {data && data.total > 0 ? ` · ${plural(locale, tt.count, data.total)}` : ''}
        </Text>
      </View>
      {error ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.muted}>{tt.errors.loadError}</Text>
          <Button label={tt.errors.retry} kind="secondary" onPress={load} />
        </View>
      ) : !data ? (
        <Loading />
      ) : data.total === 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{tt.empty.country}</Text>
          <Button label={tt.empty.first} onPress={write} />
        </View>
      ) : (
        <>
          {data.items.slice(0, 3).map((tip) => (
            <TipCard
              key={tip.id}
              tip={tip}
              compact
              onPress={() => router.push({ pathname: '/tips/[id]', params: { id: tip.id } })}
            />
          ))}
          <Button
            label={format(tt.seeAll, { count: data.total })}
            kind="secondary"
            onPress={() => router.push({ pathname: '/tips', params: { country: countryCode } })}
          />
          <Button label={tt.write} kind="secondary" onPress={write} />
        </>
      )}
      <Text style={[styles.muted, { fontSize: 12 }]}>{tt.disclaimer}</Text>
    </Card>
  );
}
