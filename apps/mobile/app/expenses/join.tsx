import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { ledgerAppRoute, type InvitePreview } from '@/expenses-api';
import { useI18n } from '@/i18n';
import { format, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Loading, Notice, SignInPrompt, styles } from '@/ui';

/** Join an expense list: from an invite link (`?token=`) or by typing the 8-character code. */
export default function JoinExpensesScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { t, locale } = useI18n();
  const e = t.expenses;
  const session = useSession();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!token);
  const secret = token ? { token } : { code };

  const message = useCallback(
    (err: unknown) => {
      const k = errorMessageKey(err);
      if (k) return t.mobile.common[k];
      if (err instanceof ApiError) {
        if (err.code === 'invite_invalid') return e.inviteInvalid;
        if (err.code === 'participant_limit') return e.inviteFull;
        return (e.errors as Record<string, string>)[err.code] ?? e.errors.generic;
      }
      return e.errors.generic;
    },
    [e, t],
  );

  const load = useCallback(
    async (s: { token?: string; code?: string }) => {
      setBusy(true);
      setError(null);
      try {
        setPreview((await session.expenses.preview(s)).preview);
      } catch (err) {
        setError(message(err));
      } finally {
        setBusy(false);
        setLoading(false);
      }
    },
    [session.expenses, message],
  );

  useEffect(() => {
    if (token && session.me) void load({ token });
  }, [token, session.me, load]);

  if (!session.me) return <SignInPrompt />;
  if (loading) return <Loading />;

  const open = (path: string) => {
    // `/az/trips/t1/expenses` → app route.
    const parts = path.split('/').filter(Boolean);
    const route =
      parts[1] === 'trips'
        ? ledgerAppRoute({ kind: 'trip', id: parts[2] ?? '' })
        : ledgerAppRoute({ kind: 'plan', id: parts[3] ?? '' });
    router.replace(route);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Stack.Screen options={{ title: e.join.codeTitle }} />
      {!preview ? (
        <Card style={{ gap: 10 }}>
          {token ? (
            error && <Text style={{ fontWeight: '700', color: colors.text }}>{error}</Text>
          ) : (
            <>
              <Text style={styles.label}>{e.join.codeLabel}</Text>
              <TextInput
                style={[styles.input, { fontSize: 22, letterSpacing: 3, fontWeight: '700' }]}
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
              />
              <Text style={styles.muted}>{e.join.codeHint}</Text>
              {error && <Notice tone="error" text={error} />}
              <Button label={e.join.codeSubmit} busy={busy} onPress={() => void load({ code })} />
            </>
          )}
          {token && (
            <Button label={e.toTrips} kind="secondary" onPress={() => router.replace('/trips')} />
          )}
        </Card>
      ) : preview.alreadyMember ? (
        <Card style={{ gap: 10 }}>
          <Text style={{ color: colors.text }}>{e.join.already}</Text>
          <Button label={e.join.open} onPress={() => open(preview.ledgerPath)} />
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={styles.h1}>
            {format(e.join.title, { owner: preview.ownerName })}
          </Text>
          <Text style={{ fontWeight: '700', color: colors.text, fontSize: 17 }}>
            {preview.title}
          </Text>
          <Text style={styles.muted}>{preview.dates}</Text>
          <Text style={styles.muted}>{plural(locale, e.join.members, preview.memberCount)}</Text>
          {preview.linkName && (
            <Notice text={format(e.join.linkName, { name: preview.linkName })} />
          )}
          <Text style={{ color: colors.text, lineHeight: 20 }}>
            {preview.myName
              ? format(e.join.privacy, { name: preview.linkName ?? preview.myName })
              : e.join.privacyNoName}
          </Text>
          {!preview.myName && (
            <View>
              <Text style={styles.label}>{e.join.yourName}</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={40} />
            </View>
          )}
          {error && <Notice tone="error" text={error} />}
          <Button
            label={e.join.accept}
            busy={busy}
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await session.expenses.accept(secret, name || undefined);
                router.replace(ledgerAppRoute(r.ledger.subject));
              } catch (err) {
                setError(message(err));
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button
            label={e.join.decline}
            kind="secondary"
            onPress={() => router.replace('/trips')}
          />
          <Text style={[styles.muted, { fontSize: 13 }]}>{e.noMoney}</Text>
        </Card>
      )}
    </ScrollView>
  );
}
