import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError, errorMessageKey } from '@/api-core';
import { useI18n } from '@/i18n';
import { LOCALES, countryName, isLocale } from '@/i18n-core';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, Notice, styles } from '@/ui';

const LANGUAGE_NAMES = { az: 'Azərbaycanca', en: 'English', ru: 'Русский', tr: 'Türkçe' } as const;

export default function Profile() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const me = session.me;
  const [name, setName] = useState('');
  const [airport, setAirport] = useState('');
  const [passport, setPassport] = useState('AZ');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'warn' | 'error' } | null>(null);
  const [badFields, setBadFields] = useState<string[]>([]);

  useEffect(() => {
    if (!me) return;
    setName(me.displayName ?? '');
    setAirport(me.homeAirport ?? '');
    setPassport(me.passportCountryCode);
  }, [me]);

  if (!me) {
    return (
      <View style={{ padding: 16, gap: 16 }}>
        <Card style={{ gap: 14 }}>
          <Text style={styles.muted}>{t.mobile.profile.signInPrompt}</Text>
          <Button label={t.mobile.profile.signIn} onPress={() => router.push('/sign-in')} />
        </Card>
        <LanguagePicker />
      </View>
    );
  }

  const save = async () => {
    setBusy(true);
    setMessage(null);
    setBadFields([]);
    try {
      const updated = await session.api.updateMe({
        displayName: name,
        homeAirport: airport,
        passportCountryCode: passport,
        locale,
      });
      session.setMe(updated);
      setMessage({ text: t.profile.saved, tone: 'warn' });
    } catch (e) {
      if (e instanceof ApiError && e.fields) setBadFields(e.fields);
      const key = errorMessageKey(e);
      setMessage({ text: key ? t.mobile.common[key] : t.mobile.profile.invalid, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Card style={{ gap: 6 }}>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{t.profile.signedInAs}</Text>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{me.email}</Text>
        {me.premium ? (
          <Text style={{ color: colors.brand, fontWeight: '600' }}>{t.mobile.profile.premium}</Text>
        ) : null}
      </Card>

      <Card style={{ gap: 16 }}>
        <View>
          <Text style={styles.label}>{t.profile.nameLabel}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={[
              styles.input,
              badFields.includes('displayName') && { borderColor: colors.danger },
            ]}
            autoComplete="name"
            maxLength={60}
            accessibilityLabel={t.profile.nameLabel}
          />
        </View>
        <View>
          <Text style={styles.label}>{t.profile.passportLabel}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(session.config?.passports ?? [passport]).map((p) => (
              <Chip
                key={p}
                label={countryName(locale, p)}
                selected={passport === p}
                onPress={() => setPassport(p)}
              />
            ))}
          </View>
        </View>
        <View>
          <Text style={styles.label}>{t.profile.homeAirportLabel}</Text>
          <TextInput
            value={airport}
            onChangeText={(v) => setAirport(v.toUpperCase())}
            style={[
              styles.input,
              badFields.includes('homeAirport') && { borderColor: colors.danger },
            ]}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={3}
            accessibilityLabel={t.profile.homeAirportLabel}
            accessibilityHint={t.profile.homeAirportHint}
          />
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
            {badFields.includes('homeAirport')
              ? t.profile.homeAirportError
              : t.profile.homeAirportHint}
          </Text>
        </View>
        {message ? <Notice text={message.text} tone={message.tone} /> : null}
        <Button label={t.profile.save} onPress={() => void save()} busy={busy} />
      </Card>

      <MoreMenu />
      <PushCard />
      <LanguagePicker />
      <Button
        label={t.mobile.profile.signOut}
        kind="secondary"
        onPress={() => void session.signOut()}
      />
    </ScrollView>
  );
}

function MoreMenu() {
  const { t } = useI18n();
  const router = useRouter();
  const m = t.mobile.menu;
  const items = [
    { label: m.buddy, go: () => router.push('/buddy') },
    { label: m.claims, go: () => router.push('/claims') },
    { label: m.reminders, go: () => router.push('/reminders') },
  ];
  return (
    <Card style={{ gap: 4 }}>
      <Text style={styles.label} accessibilityRole="header">
        {m.title}
      </Text>
      {items.map((i) => (
        <Pressable
          key={i.label}
          accessibilityRole="button"
          onPress={i.go}
          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 }}
        >
          <Text style={{ color: colors.text, fontSize: 16 }}>{i.label}</Text>
          <Text style={{ color: colors.muted }}>→</Text>
        </Pressable>
      ))}
    </Card>
  );
}

function LanguagePicker() {
  const { t, locale, setLocale } = useI18n();
  return (
    <Card style={{ gap: 10 }}>
      <Text style={styles.label}>{t.profile.localeLabel}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LOCALES.map((l) => (
          <Chip
            key={l}
            label={LANGUAGE_NAMES[l]}
            selected={locale === l}
            onPress={() => isLocale(l) && setLocale(l)}
          />
        ))}
      </View>
    </Card>
  );
}

function PushCard() {
  const { t } = useI18n();
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const tp = t.mobile.push;
  const turnOn = async () => {
    setBusy(true);
    setNote(null);
    const status = await session.turnOnPush();
    setBusy(false);
    if (status === 'denied') setNote(tp.denied);
    else if (status === 'unsupported') setNote(tp.unsupported);
    else if (status === 'error') setNote(tp.error);
  };
  return (
    <Card style={{ gap: 10 }}>
      <Text style={styles.label}>{tp.title}</Text>
      {session.pushToken ? (
        <Text style={{ color: '#11643a', fontWeight: '600' }}>{tp.on}</Text>
      ) : (
        <Button label={tp.enable} kind="secondary" busy={busy} onPress={() => void turnOn()} />
      )}
      {note ? <Notice text={note} /> : null}
    </Card>
  );
}
