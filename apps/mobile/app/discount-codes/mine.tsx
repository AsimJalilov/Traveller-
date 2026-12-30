import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { Text } from '@/themed-text';
import type { MyDiscountCodes } from '@/discount-codes-api';
import { useI18n } from '@/i18n';
import { format, formatDate, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, Notice, SignInPrompt, styles } from '@/ui';

export default function MyDiscountCodes() {
  const { t, locale } = useI18n();
  const tc = t.discountCodes;
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<MyDiscountCodes | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!session.me) return;
    setError(false);
    try {
      setData(await session.discountCodes.mine());
    } catch {
      setError(true);
    }
  }, [session.discountCodes, session.me]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!session.me) return <SignInPrompt />;
  if (error) return <ErrorState message={tc.errors.loadError} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const reasonText = (status: string, reason: string | null) => {
    if (status === 'pending') return tc.status.pendingNote;
    if (status === 'hidden' && reason === 'auto') return tc.status.autoHidden;
    if (reason === 'admin:suspended') return tc.status.suspendedNote;
    if (reason?.startsWith('admin:'))
      return (tc.rejectReason as Record<string, string>)[reason.slice(6)] ?? tc.rejectReason.other;
    return null;
  };

  const withdraw = (id: string) =>
    Alert.alert(tc.withdrawTitle, tc.withdrawConfirm, [
      { text: tc.form.cancel, style: 'cancel' },
      {
        text: tc.withdraw,
        style: 'destructive',
        onPress: () => void session.discountCodes.withdraw(id).then(load, () => setError(true)),
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={styles.h1} accessibilityRole="header">
        {tc.mine}
      </Text>
      <Text style={styles.muted}>{format(tc.mineView.activeUsage, { n: data.activeCount })}</Text>
      {data.poster.premoderated ? <Text style={styles.muted}>{tc.mineView.premodNote}</Text> : null}
      <Button label={tc.share} onPress={() => router.push('/discount-codes/new')} />
      {data.items.length === 0 ? (
        <Card>
          <Text style={{ fontWeight: '700', color: colors.text }}>{tc.empty.mine}</Text>
          <Text style={styles.muted}>{tc.empty.hint}</Text>
        </Card>
      ) : null}
      {data.items.map((c) => {
        const reason = reasonText(c.status, c.statusReason);
        return (
          <Card key={c.id} style={{ gap: 6 }}>
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>
              {`${tc.categories[c.category].toUpperCase()} · ${c.kind === 'public' ? tc.kind.public : tc.kind.single_use}`}
            </Text>
            <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{c.brand}</Text>
            <Text
              selectable
              style={{ fontFamily: 'Courier', letterSpacing: 2, color: colors.text }}
            >
              {c.code}
            </Text>
            <Text style={{ color: colors.text }}>
              {`${formatDate(locale, c.validUntil)} · ${format(tc.percentValue, { n: c.percent })}`}
            </Text>
            <Text style={{ fontWeight: '600', color: colors.text }}>
              {`${tc.status.label}: ${(tc.status as Record<string, string>)[c.status] ?? c.status}`}
            </Text>
            {reason ? <Notice text={reason} /> : null}
            <Text style={styles.muted}>
              {`${plural(locale, tc.mineView.reveals, c.reveals)} · ${format(tc.feedback.summary, { worked: c.worked, failed: c.failed })}`}
            </Text>
            {c.editable ? (
              <View style={{ gap: 8 }}>
                <Button
                  label={tc.edit}
                  kind="secondary"
                  onPress={() =>
                    void Linking.openURL(session.webUrl(`/discount-codes/${c.id}/edit`, locale))
                  }
                />
                <Button label={tc.withdraw} kind="danger" onPress={() => withdraw(c.id)} />
              </View>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}
