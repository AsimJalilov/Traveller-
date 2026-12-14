import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { errorMessageKey, type Checklist } from '@/api-core';
import { useI18n } from '@/i18n';
import { format, formatDate, plural } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, ErrorState, Loading, Notice, Toggle, styles } from '@/ui';

export default function ChecklistScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const [data, setData] = useState<Checklist | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const c = await session.features.checklist(slug, session.passport, locale);
      setData(c);
      setChecked(new Set(c.checked));
    } catch (e) {
      setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    }
  }, [session.features, session.passport, slug, locale, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const toggle = async (id: string, value: boolean) => {
    const next = new Set(checked);
    if (value) next.add(id);
    else next.delete(id);
    setChecked(next);
    setSaveError(false);
    if (!session.me) return; // guests: kept on screen only
    try {
      await session.features.tick(id, value);
    } catch {
      setChecked(checked); // roll back
      setSaveError(true);
    }
  };

  const requiredLeft = data.items.filter((i) => i.required && !checked.has(i.id)).length;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Stack.Screen options={{ title: data.name }} />
      <Text style={styles.h1} accessibilityRole="header">
        {`${data.flag} ${data.name}`}
      </Text>
      {data.freshness.status === 'needs_review' ? <Notice text={t.visa.staleWarning} /> : null}
      {data.intro ? <Text style={styles.muted}>{data.intro}</Text> : null}

      <Card style={{ gap: 8 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
          {t.visa.checklistTitle}
        </Text>
        <Text style={{ color: requiredLeft ? colors.muted : '#11643a', fontWeight: '600' }}>
          {requiredLeft ? plural(locale, t.visa.requiredLeft, requiredLeft) : t.visa.ready}
        </Text>
        {!session.me ? <Notice text={t.visa.signInToSave} /> : null}
        {saveError ? <Notice text={t.visa.saveError} tone="error" /> : null}
        {data.items.map((item) => (
          <View
            key={item.id}
            style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 }}
          >
            <Toggle
              label={item.required ? item.label : `${item.label} (${t.visa.optional})`}
              value={checked.has(item.id)}
              onChange={(v) => void toggle(item.id, v)}
            />
            {item.description ? (
              <Text style={[styles.muted, { marginLeft: 36, fontSize: 14 }]}>
                {item.description}
              </Text>
            ) : null}
          </View>
        ))}
      </Card>

      {data.visaType !== 'visa_free' ? (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              {t.visa.appointmentTitle}
            </Text>
            <Text style={styles.muted}>{t.visa.appointmentText}</Text>
            {data.appointmentUrl ? (
              <Button
                label={
                  data.appointmentProvider
                    ? format(t.visa.appointmentButton, { provider: data.appointmentProvider })
                    : t.visa.appointmentButtonGeneric
                }
                onPress={() => void Linking.openURL(data.appointmentUrl ?? '')}
              />
            ) : (
              <Notice text={t.visa.appointmentNone} />
            )}
            {data.waitlistInfo ? (
              <View style={{ gap: 4 }}>
                <Text style={styles.label}>{t.visa.waitlistTitle}</Text>
                <Text style={styles.muted}>{data.waitlistInfo}</Text>
              </View>
            ) : null}
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              {t.visa.remindTitle}
            </Text>
            <Text style={styles.muted}>{t.visa.remindText}</Text>
            <Button
              label={t.visa.remindCta}
              kind="secondary"
              onPress={() =>
                session.me
                  ? router.push({
                      pathname: '/reminders/new',
                      params: { destination: data.destinationCode },
                    })
                  : router.push('/sign-in')
              }
            />
          </Card>
        </>
      ) : null}

      <Button
        label={t.visa.source}
        kind="secondary"
        onPress={() => void Linking.openURL(data.sourceUrl)}
      />
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {format(t.visa.lastVerified, { date: formatDate(locale, data.lastVerifiedAt) })}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{t.visa.disclaimer}</Text>
    </ScrollView>
  );
}
