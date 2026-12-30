import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey, type MemberProfile } from '@/api-core';
import { ratingLabel } from '@/buddy-ui';
import { useI18n } from '@/i18n';
import { countryName, format, formatDate, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const b = t.buddy;
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setMember(await session.more.member(id));
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? t.buddy.errors.join.notFound
          : t.mobile.common[errorMessageKey(e) ?? 'networkError'],
      );
    }
  }, [id, session.more, t]);

  useEffect(() => {
    if (session.me) void load();
  }, [load, session.me]);

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!member) return <Loading />;

  const name = member.displayName ?? '—';
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: colors.brandSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          <Text style={{ fontSize: 22, fontWeight: '700', color: colors.brand }}>
            {name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {name}
          </Text>
          {member.verified ? (
            <Text
              style={{ color: colors.brand, fontWeight: '600' }}
            >{`✓ ${b.plans.verified}`}</Text>
          ) : null}
          <Text style={styles.muted}>
            {format(b.plans.memberSince, { date: formatDate(locale, member.memberSince) })}
          </Text>
          <Text style={styles.muted}>{plural(locale, b.member.plans, member.plans)}</Text>
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {ratingLabel(locale, b.rating.summary, member.rating) ?? b.rating.none}
          </Text>
        </View>
      </Card>
      <Text style={styles.label} accessibilityRole="header">
        {b.member.reviews}
      </Text>
      {member.reviews.length === 0 ? <Text style={styles.muted}>{b.member.noReviews}</Text> : null}
      {member.reviews.map((r, i) => (
        <Card key={`${r.createdAt}-${i}`} style={{ gap: 4 }}>
          <Text
            style={{ color: colors.text, fontWeight: '700' }}
            accessibilityLabel={plural(locale, b.rating.star, r.stars)}
          >
            {'★'.repeat(r.stars) + '☆'.repeat(5 - r.stars)}
          </Text>
          {r.comment ? <Text style={{ color: colors.text }}>{r.comment}</Text> : null}
          <Text style={[styles.muted, { fontSize: 13 }]}>
            {`${r.raterName ?? '—'} · ${format(b.member.trip, { destination: countryName(locale, r.destinationCode) })} · ${formatDate(locale, r.createdAt)}`}
          </Text>
        </Card>
      ))}
    </ScrollView>
  );
}
