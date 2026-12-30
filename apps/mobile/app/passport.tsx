import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type PassportListRow, type PassportOverview } from '@/api-core';
import { useI18n } from '@/i18n';
import { countryName, format, formatDate, plural } from '@/i18n-core';
import { latestDayText, ruleReason } from '@/passport-ui';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, SignInPrompt, styles } from '@/ui';

/** Pasportum: where the passport is no longer (or soon not) enough; verified rules only. */
export default function PassportScreen() {
  const { t, locale } = useI18n();
  const tp = t.passportValidity;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<PassportOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schengenOpen, setSchengenOpen] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(null);
    try {
      setData(await session.api.passportCheck(locale));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.api, session.me, locale, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const goProfile = () => router.push('/profile');

  if (!data.expiresOn)
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Card style={{ gap: 12, alignItems: 'center' }}>
          <Text style={{ fontSize: 36 }} accessibilityElementsHidden importantForAccessibility="no">
            {'🛂'}
          </Text>
          <Text
            style={[styles.h1, { fontSize: 20, textAlign: 'center' }]}
            accessibilityRole="header"
          >
            {tp.emptyTitle}
          </Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>{tp.emptyBody}</Text>
          <Button label={tp.addDate} onPress={goProfile} />
        </Card>
      </ScrollView>
    );

  const expired = data.status === 'expired';
  const pill = expired
    ? { text: tp.expiredPill, bg: colors.dangerBg, fg: colors.dangerText }
    : data.blocked.length > 0
      ? {
          text: plural(locale, tp.blockedPill, data.blocked.length),
          bg: colors.warnBg,
          fg: colors.warnText,
        }
      : { text: format(tp.timeLeft, { n: data.monthsLeft }), bg: colors.subtle, fg: colors.text };

  const row = (r: PassportListRow, soon: boolean) => (
    <Pressable
      key={r.code}
      accessibilityRole="link"
      disabled={!r.slug}
      onPress={() =>
        r.slug && router.push({ pathname: '/country/[slug]', params: { slug: r.slug } })
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingVertical: 6,
      }}
    >
      <Text style={{ fontSize: 24 }} accessibilityElementsHidden importantForAccessibility="no">
        {r.flag}
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>
          {countryName(locale, r.code)}
        </Text>
        <Text style={styles.muted}>
          {soon ? latestDayText(tp, locale, r.basis, r.latestDay) : ruleReason(tp, r)}
        </Text>
        {r.idCardAccepted ? <Text style={styles.muted}>{tp.idCard}</Text> : null}
      </View>
      <Text style={{ color: colors.muted }}>→</Text>
    </Pressable>
  );

  const list = (key: string, rows: PassportListRow[], soon: boolean) => {
    const schengen = rows.filter((r) => r.schengen);
    const others = rows.filter((r) => !r.schengen);
    const first = schengen[0];
    const opened = !!schengenOpen[key];
    return (
      <>
        {first && schengen.length > 1 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: opened }}
              onPress={() => setSchengenOpen((p) => ({ ...p, [key]: !opened }))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}
            >
              <Text
                style={{ fontSize: 24 }}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {'🇪🇺'}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 16 }}>
                  {format(tp.schengenGroup, { n: schengen.length })}
                </Text>
                <Text style={styles.muted}>
                  {soon
                    ? latestDayText(tp, locale, first.basis, first.latestDay)
                    : ruleReason(tp, first)}
                </Text>
              </View>
              <Text style={{ fontSize: 18, color: colors.muted }}>{opened ? '▴' : '▾'}</Text>
            </Pressable>
            {opened ? (
              <View style={{ paddingLeft: 16 }}>{schengen.map((r) => row(r, soon))}</View>
            ) : null}
          </>
        ) : (
          schengen.map((r) => row(r, soon))
        )}
        {others.map((r) => row(r, soon))}
      </>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <Card style={{ gap: 8 }}>
        <Text style={styles.h1} accessibilityRole="header">
          {tp.title}
        </Text>
        <Text style={{ color: colors.text }}>
          {format(tp.expiresOn, {
            country: countryName(locale, data.countryCode),
            date: formatDate(locale, data.expiresOn),
          })}
        </Text>
        <View style={[styles.badge, { backgroundColor: pill.bg }]}>
          <Text style={[styles.badgeText, { color: pill.fg }]}>{pill.text}</Text>
        </View>
        <Pressable
          accessibilityRole="link"
          onPress={goProfile}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: colors.brand, fontWeight: '600' }}>{tp.changeDate}</Text>
        </Pressable>
      </Card>

      {expired ? (
        <Card style={{ backgroundColor: colors.dangerBg }}>
          <Text style={{ color: colors.dangerText, fontWeight: '600' }}>{tp.expiredBody}</Text>
        </Card>
      ) : data.blocked.length === 0 && data.soon.length === 0 ? (
        <Card>
          <Text style={{ color: colors.text }}>{tp.noneBlocked}</Text>
        </Card>
      ) : (
        <>
          {data.blocked.length > 0 ? (
            <Card style={{ gap: 4 }}>
              <Text style={styles.label} accessibilityRole="header">
                {plural(locale, tp.blockedTitle, data.blocked.length)}
              </Text>
              {list('blocked', data.blocked, false)}
            </Card>
          ) : null}
          {data.soon.length > 0 ? (
            <Card style={{ gap: 4 }}>
              <Text style={styles.label} accessibilityRole="header">
                {plural(locale, tp.soonTitle, data.soon.length)}
              </Text>
              {list('soon', data.soon, true)}
            </Card>
          ) : null}
        </>
      )}

      <Card style={{ gap: 6, backgroundColor: colors.subtle }}>
        <Text style={{ color: colors.text }}>
          {format(tp.coverage, { r: data.ruleCount, k: data.noRuleCount })}
        </Text>
        <Text style={[styles.muted, { fontSize: 12 }]}>{tp.disclaimer}</Text>
      </Card>
      <Button label={tp.tripsLink} kind="secondary" onPress={() => router.push('/trips')} />
    </ScrollView>
  );
}
