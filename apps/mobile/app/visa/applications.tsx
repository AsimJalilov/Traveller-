import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type VisaApplicationItem } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

/** "Müraciətlərim": tracked visa applications (active first), at most 10 active. */
export default function VisaApplicationsScreen() {
  const { t, locale } = useI18n();
  const g = t.visaGuide;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<{
    items: (VisaApplicationItem & { slug: string | null })[];
    active: number;
    maxActive: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setData(await session.guide.applications());
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.me, session.guide, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Stack.Screen options={{ title: g.applications.title }} />
      <Text style={styles.h1} accessibilityRole="header">
        {g.applications.title}
      </Text>
      <Text style={styles.muted}>
        {format(g.applications.subtitle, { count: data.active, max: data.maxActive })}
      </Text>
      {data.items.length === 0 ? <Text style={styles.muted}>{g.applications.empty}</Text> : null}
      {data.items.map((a) => {
        const slug = a.slug;
        const status =
          a.decision !== 'pending'
            ? g.tracker.decisions[a.decision]
            : `${format(g.tracker.stepOf, { n: a.position.number, total: a.position.total })}${
                a.position.next ? ` · ${g.tracker.steps[a.position.next]}` : ''
              }`;
        return (
          <Pressable
            key={a.id}
            accessibilityRole="button"
            disabled={!slug}
            onPress={() => slug && router.push({ pathname: '/visa/[slug]', params: { slug } })}
          >
            <Card style={{ gap: 4, minHeight: 44 }}>
              <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16 }}>
                {countryName(locale, a.destinationCode)}
              </Text>
              <View>
                <Text style={styles.muted}>{status}</Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
