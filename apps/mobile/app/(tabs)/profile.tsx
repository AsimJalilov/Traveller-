import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert as NativeAlert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError, errorMessageKey, type TripUsage } from '@/api-core';
import { useI18n } from '@/i18n';
import { DateField } from '@/date-field';
import { LOCALES, countryName, format, formatDate, isLocale } from '@/i18n-core';
import { OfflineTripsCard } from '@/offline-ui';
import { HolidayReminderCard } from '@/holiday-ui';
import { useSession } from '@/session';
import { colors } from '@/theme';
import { Button, Card, Chip, Notice, Toggle, styles } from '@/ui';

const CURRENCIES = ['AZN', 'USD', 'EUR'] as const;

const LANGUAGE_NAMES = { az: 'Azərbaycanca', en: 'English', ru: 'Русский', tr: 'Türkçe' } as const;

/** Expiry input bounds: 2000-01-01 … today + 15 years (the server checks the same). */
const EXPIRY_MIN = '2000-01-01';
const expiryMax = () => {
  const d = new Date();
  return `${d.getFullYear() + 15}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d.getDate(), 28)).padStart(2, '0')}`;
};

export default function Profile() {
  const { t, locale } = useI18n();
  const session = useSession();
  const router = useRouter();
  const me = session.me;
  const tp = t.passportValidity;
  const [name, setName] = useState('');
  const [airport, setAirport] = useState('');
  const [passport, setPassport] = useState('AZ');
  const [currency, setCurrency] = useState('AZN');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'warn' | 'error' } | null>(null);
  const [badFields, setBadFields] = useState<string[]>([]);
  // Passport expiry: the only passport detail besides the country (optional, encrypted).
  const [expiry, setExpiry] = useState('');
  const [remindExpiry, setRemindExpiry] = useState(true);
  const [savedWithExpiry, setSavedWithExpiry] = useState(false);

  useEffect(() => {
    if (!me) return;
    setName(me.displayName ?? '');
    setAirport(me.homeAirport ?? '');
    setPassport(me.passportCountryCode);
    setCurrency(me.currency);
    setExpiry(me.passport?.expiresOn ?? '');
    setRemindExpiry(me.passport?.remindExpiry ?? true);
  }, [me]);

  if (!me) {
    return (
      <View style={{ padding: 16, gap: 16 }}>
        {session.offline ? (
          // Offline is not "signed out": only the saved packs, no sign-in card.
          session.packs.length > 0 ? (
            <OfflineTripsCard />
          ) : (
            <Card>
              <Text style={styles.muted}>{t.offlinePack.emptyOffline}</Text>
            </Card>
          )
        ) : (
          <Card style={{ gap: 14 }}>
            <Text style={styles.muted}>{t.mobile.profile.signInPrompt}</Text>
            <Button label={t.mobile.profile.signIn} onPress={() => router.push('/sign-in')} />
          </Card>
        )}
        {!session.offline && session.config?.discountCodesEnabled ? (
          <Card>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/discount-codes')}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                minHeight: 44,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: colors.text, fontSize: 16 }}>
                {t.mobile.menu.discountCodes}
              </Text>
              <Text style={{ color: colors.muted }}>→</Text>
            </Pressable>
          </Card>
        ) : null}
        {!session.offline && session.config?.travelTipsEnabled !== false ? (
          <Card>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/tips')}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                minHeight: 44,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: colors.text, fontSize: 16 }}>{t.mobile.menu.tips}</Text>
              <Text style={{ color: colors.muted }}>→</Text>
            </Pressable>
          </Card>
        ) : null}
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
        currency,
        locale,
        passportExpiresOn: expiry.trim() === '' ? null : expiry.trim(),
        ...(expiry ? { remindPassportExpiry: remindExpiry } : {}),
      });
      session.setMe(updated);
      setSavedWithExpiry(!!updated.passport?.expiresOn);
      setMessage({ text: t.profile.saved, tone: 'warn' });
    } catch (e) {
      if (e instanceof ApiError && e.fields) setBadFields(e.fields);
      setSavedWithExpiry(false);
      const key = errorMessageKey(e);
      const expiryBad = e instanceof ApiError && !!e.fields?.includes('passportExpiresOn');
      setMessage({
        text: expiryBad
          ? t.passportValidity.expiryError
          : key
            ? t.mobile.common[key]
            : t.mobile.profile.invalid,
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <TripsRow />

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
        <View style={{ gap: 6 }}>
          <DateField
            label={tp.expiryLabel}
            value={expiry}
            onChange={setExpiry}
            min={EXPIRY_MIN}
            max={expiryMax()}
            emptyLabel={tp.pickDate}
            hint="2027-08-15"
            a11yLabel={format(tp.pickerLabel, {
              value: expiry ? formatDate(locale, expiry) : tp.notSelected,
            })}
          />
          {badFields.includes('passportExpiresOn') ? (
            <Text style={{ color: colors.danger, fontSize: 13 }} accessibilityRole="alert">
              {tp.expiryError}
            </Text>
          ) : null}
          <Text style={[styles.muted, { fontSize: 13 }]}>{tp.expiryHint}</Text>
          {me.passport?.expiresOn && passport !== me.passportCountryCode ? (
            <Notice text={tp.countryChangeNote} />
          ) : null}
          {expiry ? (
            <>
              <Toggle
                variant="switch"
                label={tp.remindLabel}
                value={remindExpiry}
                onChange={setRemindExpiry}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => setExpiry('')}
                style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
              >
                <Text style={{ color: colors.danger, fontWeight: '600' }}>{tp.clear}</Text>
              </Pressable>
            </>
          ) : null}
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
        <View>
          <Text style={styles.label}>{t.profile.currencyLabel}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CURRENCIES.map((c) => (
              <Chip
                key={c}
                label={`${c} · ${t.profile.currencies[c]}`}
                selected={currency === c}
                onPress={() => setCurrency(c)}
              />
            ))}
          </View>
          <Text style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
            {t.profile.currencyHint}
          </Text>
        </View>
        {message ? <Notice text={message.text} tone={message.tone} /> : null}
        {message?.tone === 'warn' && savedWithExpiry ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/passport')}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: colors.brand, fontWeight: '600' }}>{`${tp.seeResult} →`}</Text>
          </Pressable>
        ) : null}
        <Button label={t.profile.save} onPress={() => void save()} busy={busy} />
      </Card>

      <MoreMenu />
      <PushCard />
      <HolidayReminderCard />
      <LanguagePicker />
      <Button
        label={t.mobile.profile.signOut}
        kind="secondary"
        onPress={() => void session.signOut()}
      />
      <DeleteAccount />
    </ScrollView>
  );
}

/** The word users type to confirm deletion; the same as on the website. */
const CONFIRM_WORD = 'DELETE';

function DeleteAccount() {
  const { t } = useI18n();
  const session = useSession();
  const p = t.profile;
  const [word, setWord] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirmed = word.trim().toUpperCase() === CONFIRM_WORD;

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await session.deleteAccount(word);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'billing') setError(p.deleteBillingError);
      else if (e instanceof ApiError && e.code === 'confirm') setError(p.deleteError);
      else setError(t.mobile.common[errorMessageKey(e) ?? 'networkError']);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 10, borderColor: colors.danger, borderWidth: 1 }}>
      <Text style={[styles.label, { color: colors.danger }]} accessibilityRole="header">
        {p.dangerTitle}
      </Text>
      <Text style={styles.muted}>{p.dangerText}</Text>
      <Text style={styles.label}>{format(p.deleteConfirmLabel, { word: CONFIRM_WORD })}</Text>
      <TextInput
        value={word}
        onChangeText={setWord}
        autoCapitalize="characters"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={format(p.deleteConfirmLabel, { word: CONFIRM_WORD })}
      />
      {error ? <Notice text={error} tone="error" /> : null}
      <Button
        label={p.deleteButton}
        kind="danger"
        busy={busy}
        disabled={!confirmed}
        onPress={() =>
          NativeAlert.alert(p.dangerTitle, p.dangerText, [
            { text: t.mobile.common.cancel, style: 'cancel' },
            { text: p.deleteButton, style: 'destructive', onPress: () => void run() },
          ])
        }
      />
    </Card>
  );
}

/** "Səfərlərim" at the top of Profile, with the upcoming count ("2 / 3"). */
function TripsRow() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const session = useSession();
  const [usage, setUsage] = useState<TripUsage | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      session.more
        .trips(locale)
        .then((r) => live && setUsage(r.usage))
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, [session.more, locale]),
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        usage ? `${t.trips.title}, ${usage.used} / ${usage.limit}` : t.trips.title
      }
      onPress={() => router.push('/trips')}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 24 }} accessibilityElementsHidden importantForAccessibility="no">
          {'🧳'}
        </Text>
        <Text style={{ flex: 1, color: colors.text, fontSize: 17, fontWeight: '700' }}>
          {t.trips.title}
        </Text>
        {usage ? (
          <Text style={{ color: usage.full ? colors.warnText : colors.muted, fontWeight: '600' }}>
            {`${usage.used} / ${usage.limit}`}
          </Text>
        ) : null}
        <Text style={{ color: colors.muted }}>→</Text>
      </Card>
    </Pressable>
  );
}

function MoreMenu() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const session = useSession();
  const m = t.mobile.menu;
  const items = [
    ...(session.config?.discountCodesEnabled
      ? [{ label: m.discountCodes, go: () => router.push('/discount-codes') }]
      : []),
    ...(session.config?.travelTipsEnabled !== false
      ? [
          { label: m.tips, go: () => router.push('/tips') },
          ...(session.me ? [{ label: m.tipsMine, go: () => router.push('/tips/mine') }] : []),
        ]
      : []),
    { label: t.passportValidity.menu, go: () => router.push('/passport') },
    ...(session.config?.holidaysEnabled !== false
      ? [{ label: t.holidays.navLabel, go: () => router.push('/holidays') }]
      : []),
    { label: m.buddy, go: () => router.push('/buddy') },
    { label: m.claims, go: () => router.push('/claims') },
    { label: m.reminders, go: () => router.push('/reminders') },
    { label: m.privacy, go: () => void Linking.openURL(session.webUrl('/privacy', locale)) },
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
