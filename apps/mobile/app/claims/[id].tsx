import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, type ClaimDetail } from '@/api-core';
import { useI18n } from '@/i18n';
import { format, formatDate, formatDateTime } from '@/i18n-core';
import { formatMinor } from '@/money';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Card, ErrorState, Loading, Notice, SignInPrompt, styles } from '@/ui';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

export default function ClaimScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const d = t.claim.detail;
  const [claim, setClaim] = useState<ClaimDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setClaim(await session.more.claim(id));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [id, session.more, t]);

  useEffect(() => {
    if (session.me) void load();
  }, [load, session.me]);

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!claim) return <Loading />;

  const money = (minor: number) => formatMinor(locale, minor, claim.currency);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {`${claim.fromIata} → ${claim.toIata}`}
      </Text>
      <Text style={styles.muted}>
        {format(t.mobile.claims.flight, {
          flight: claim.flightNumber,
          date: formatDate(locale, claim.flightDate),
        })}
      </Text>
      <Card style={{ gap: 8 }}>
        <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 17 }}>
          {t.claim.status[claim.status]}
        </Text>
        <Row label={d.passenger} value={claim.passengerName} />
        {claim.bookingRef ? <Row label={d.bookingRef} value={claim.bookingRef} /> : null}
        {claim.payoutIban ? <Row label={d.iban} value={claim.payoutIban} /> : null}
        {claim.signedAt ? (
          <Text style={styles.muted}>
            {format(d.signed, { date: formatDate(locale, claim.signedAt) })}
          </Text>
        ) : null}
      </Card>
      {claim.status === 'signed' ? <Notice text={d.nextSigned} /> : null}
      {claim.feeMinor !== null && claim.payoutMinor !== null ? (
        <Card style={{ gap: 6 }}>
          <Text style={{ color: colors.text }}>
            {format(d.fee, { fee: claim.feePercent, amount: money(claim.feeMinor) })}
          </Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            {format(claim.status === 'payout_sent' ? d.paidOut : d.payout, {
              amount: money(claim.payoutMinor),
            })}
          </Text>
        </Card>
      ) : null}
      <Text style={[styles.label, { marginTop: 6 }]} accessibilityRole="header">
        {d.timeline}
      </Text>
      {claim.events.map((e, i) => (
        <Card key={`${e.createdAt}-${i}`} style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{t.claim.status[e.status]}</Text>
          <Text style={[styles.muted, { fontSize: 13 }]}>
            {formatDateTime(locale, e.createdAt)}
          </Text>
          {e.note ? <Text style={{ color: colors.text }}>{e.note}</Text> : null}
        </Card>
      ))}
    </ScrollView>
  );
}
