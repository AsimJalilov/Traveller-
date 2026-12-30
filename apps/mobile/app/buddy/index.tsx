import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import {
  errorMessageKey,
  type BuddyStatus,
  type ChatSummary,
  type MinePlans,
  type PlanCard,
} from '@/api-core';
import { PlanSummary, placeLabel } from '@/buddy-ui';
import { useI18n } from '@/i18n';
import { countryName, formatDate, formatDateTime, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, ErrorState, Loading, Notice, SignInPrompt, styles } from '@/ui';

export default function Buddy() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const b = t.buddy;
  const [status, setStatus] = useState<BuddyStatus | null>(null);
  const [plans, setPlans] = useState<PlanCard[] | null>(null);
  const [destinations, setDestinations] = useState<{ code: string; count: number }[]>([]);
  const [destination, setDestination] = useState<string | undefined>();
  const [mine, setMine] = useState<MinePlans | null>(null);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [tab, setTab] = useState<'browse' | 'mine' | 'chats'>('browse');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      const s = await session.more.buddyStatus();
      setStatus(s);
      if (!s.verified || s.suspended || !s.hasName) return;
      const [list, m, c] = await Promise.all([
        session.more.plans({ destination }),
        session.more.mine(),
        session.more.chats(),
      ]);
      setChats(c.items);
      setPlans(list.items);
      setDestinations(list.destinations);
      setMine(m);
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [destination, session.more, session.me, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!status) return <Loading />;

  if (status.suspended) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Notice text={b.suspended} tone="error" />
      </ScrollView>
    );
  }
  if (!status.verified || !status.hasName) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {b.title}
        </Text>
        <Text style={styles.muted}>{b.subtitle}</Text>
        {!status.verified ? (
          <Card style={{ gap: 10 }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>{b.status.todo}</Text>
            <Text style={styles.muted}>{t.mobile.buddy.verifyText}</Text>
            <Button
              label={t.mobile.buddy.verifyButton}
              onPress={() => void Linking.openURL(session.webUrl('/buddy/verify', locale))}
            />
          </Card>
        ) : null}
        {!status.hasName ? (
          <Card style={{ gap: 10 }}>
            <Text style={styles.muted}>{t.mobile.buddy.nameText}</Text>
            <Button
              label={b.plans.nameCta}
              kind="secondary"
              onPress={() => router.push('/profile')}
            />
          </Card>
        ) : null}
        <Text style={[styles.muted, { fontSize: 13 }]}>{b.plans.safety}</Text>
      </ScrollView>
    );
  }
  if (!plans || !mine || !chats) return <Loading />;
  const unread = chats.reduce((n, c) => n + c.unread, 0);

  const openPlan = (id: string) => router.push({ pathname: '/buddy/plans/[id]', params: { id } });

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip
          label={t.mobile.buddy.browse}
          selected={tab === 'browse'}
          onPress={() => setTab('browse')}
        />
        <Chip
          label={t.mobile.buddy.mine}
          selected={tab === 'mine'}
          onPress={() => setTab('mine')}
        />
        <Chip
          label={unread ? `${t.mobile.buddy.chats} (${unread})` : t.mobile.buddy.chats}
          selected={tab === 'chats'}
          onPress={() => setTab('chats')}
        />
      </View>
      <Button label={t.mobile.buddy.newPlan} onPress={() => router.push('/buddy/new')} />
      {tab === 'chats' ? (
        <>
          {chats.length === 0 ? <Text style={styles.muted}>{b.chat.noConversations}</Text> : null}
          {chats.map((c) => (
            <Pressable
              key={c.requestId}
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/buddy/chat/[id]', params: { id: c.requestId } })
              }
            >
              <Card style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontWeight: '600', color: colors.text, flexShrink: 1 }}>
                    {c.other.displayName ?? '—'}
                  </Text>
                  {c.unread ? (
                    <Text style={{ color: colors.brand, fontWeight: '700' }}>
                      {plural(locale, b.chat.unread, c.unread)}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.muted}>
                  {`${placeLabel(locale, c.destinationCode, c.city)} · ${formatDateTime(locale, c.lastAt)}`}
                </Text>
              </Card>
            </Pressable>
          ))}
        </>
      ) : tab === 'browse' ? (
        <>
          {destinations.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              <Chip
                label={b.plans.anyDestination}
                selected={!destination}
                onPress={() => setDestination(undefined)}
              />
              {destinations.map((d) => (
                <Chip
                  key={d.code}
                  label={`${countryName(locale, d.code)} (${d.count})`}
                  selected={destination === d.code}
                  onPress={() => setDestination(d.code)}
                />
              ))}
            </ScrollView>
          ) : null}
          {plans.length === 0 ? <Text style={styles.muted}>{b.plans.empty}</Text> : null}
          {plans.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => openPlan(p.id)}>
              <PlanSummary plan={p} />
            </Pressable>
          ))}
          <Text style={[styles.muted, { fontSize: 13 }]}>{b.plans.safety}</Text>
        </>
      ) : (
        <>
          <Text style={styles.label} accessibilityRole="header">
            {b.mine.plans}
          </Text>
          {mine.plans.length === 0 ? <Text style={styles.muted}>{b.mine.emptyPlans}</Text> : null}
          {mine.plans.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => openPlan(p.id)}>
              <Card style={{ gap: 4 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>
                  {placeLabel(locale, p.destinationCode, p.city)}
                </Text>
                <Text style={styles.muted}>
                  {`${formatDate(locale, p.startDate)} – ${formatDate(locale, p.endDate)} · ${b.detail.status[p.status]}`}
                </Text>
                {p.pending ? (
                  <Text style={{ color: colors.brand, fontWeight: '600' }}>
                    {plural(locale, b.mine.pending, p.pending)}
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          ))}
          <Text style={[styles.label, { marginTop: 8 }]} accessibilityRole="header">
            {b.mine.requests}
          </Text>
          {mine.requests.length === 0 ? (
            <Text style={styles.muted}>{b.mine.emptyRequests}</Text>
          ) : null}
          {mine.requests.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => openPlan(r.planId)}>
              <Card style={{ gap: 4 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>
                  {placeLabel(locale, r.destinationCode, r.city)}
                </Text>
                <Text style={styles.muted}>
                  {`${formatDate(locale, r.startDate)} – ${formatDate(locale, r.endDate)}`}
                </Text>
                <Text
                  style={{
                    color: r.status === 'accepted' ? colors.brand : colors.muted,
                    fontWeight: '600',
                  }}
                >
                  {b.detail.requestStatus[r.status]}
                </Text>
              </Card>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}
