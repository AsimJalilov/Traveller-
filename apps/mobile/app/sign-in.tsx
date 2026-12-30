import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { Text } from '@/themed-text';
import { errorMessageKey, safeAppPath } from '@/api-core';
import { useI18n } from '@/i18n';
import { format } from '@/i18n-core';
import { useSession } from '@/session';
import { Button, Card, Notice, styles } from '@/ui';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignIn() {
  const { t } = useI18n();
  const session = useSession();
  const router = useRouter();
  // `next`: the screen to return to after sign-in (e.g. the fare calendar with its route).
  const next = safeAppPath(useLocalSearchParams<{ next?: string }>().next);
  const done = () => (next ? router.dismissTo(next as never) : router.back());
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ts = t.mobile.signIn;

  const run = async (fn: () => Promise<void>, failText: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      const key = errorMessageKey(e);
      setError(
        key && !(e instanceof Error && e.name === 'AuthApiError') ? t.mobile.common[key] : failText,
      );
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = () => {
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) return setError(t.auth.invalidEmail);
    if (session.authMode === 'dev') {
      return void run(async () => {
        await session.devSignIn(value);
        done();
      }, t.auth.genericError);
    }
    void run(async () => {
      await session.sendCode(value);
      setCodeSent(true);
    }, t.auth.genericError);
  };

  const submitCode = () =>
    void run(async () => {
      await session.verifyCode(email.trim().toLowerCase(), code.trim());
      done();
    }, ts.invalidCode);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        <Card style={{ gap: 14 }}>
          <Text style={styles.h1} accessibilityRole="header">
            {t.auth.title}
          </Text>
          <Text style={styles.muted}>{ts.subtitle}</Text>
          {session.authMode === 'none' ? <Notice text={ts.notConfigured} tone="error" /> : null}
          {session.authMode === 'dev' ? <Notice text={ts.devNotice} /> : null}
          {!codeSent ? (
            <View style={{ gap: 12 }}>
              <View>
                <Text style={styles.label}>{t.auth.emailLabel}</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder={t.auth.emailPlaceholder}
                  style={styles.input}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                  onSubmitEditing={submitEmail}
                  accessibilityLabel={t.auth.emailLabel}
                />
              </View>
              {error ? <Notice text={error} tone="error" /> : null}
              <Button
                label={session.authMode === 'dev' ? ts.devSignIn : ts.sendCode}
                onPress={submitEmail}
                busy={busy}
                disabled={session.authMode === 'none'}
              />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Notice text={format(ts.codeSent, { email: email.trim() })} />
              <View>
                <Text style={styles.label}>{ts.codeLabel}</Text>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                  style={[styles.input, { letterSpacing: 6, fontSize: 22 }]}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={10}
                  onSubmitEditing={submitCode}
                  accessibilityLabel={ts.codeLabel}
                />
              </View>
              {error ? <Notice text={error} tone="error" /> : null}
              <Button
                label={ts.verify}
                onPress={submitCode}
                busy={busy}
                disabled={code.length < 6}
              />
              <Button
                label={t.auth.useAnother}
                kind="secondary"
                onPress={() => {
                  setCodeSent(false);
                  setCode('');
                  setError(null);
                }}
              />
            </View>
          )}
          <Text style={[styles.muted, { fontSize: 13 }]}>{t.auth.privacy}</Text>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
