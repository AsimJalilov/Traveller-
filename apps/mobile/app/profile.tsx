import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert as NativeAlert,
  Linking,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '@/themed-text';
import { ApiError, errorMessageKey } from '@/api-core';
import { useI18n } from '@/i18n';
import { DateField } from '@/date-field';
import { LOCALES, countryName, format, formatDate, isLocale } from '@/i18n-core';
import { OfflineTripsCard } from '@/offline-ui';
import { HolidayReminderCard } from '@/holiday-ui';
import { useSession } from '@/session';
import { colors, semantic, textStyle } from '@/theme';
import { Button, Card, Chip, Disclosure, ListRow, ListSection, Notice, Toggle, styles } from '@/ui';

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

  const field = (bad: boolean) => [styles.input, bad && { borderColor: colors.danger }];
  const initial = (me.displayName || me.email).slice(0, 1).toUpperCase();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 22 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Who is signed in */}
      <ListSection>
        <View
          accessible
          accessibilityLabel={`${me.displayName ?? ''} ${t.profile.signedInAs} ${me.email}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: semantic.tint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={[textStyle.title3, { color: colors.onFill }]}>{initial}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            {me.displayName ? (
              <Text style={[textStyle.headline, { color: semantic.label }]}>{me.displayName}</Text>
            ) : null}
            <Text style={[textStyle.subhead, { color: semantic.secondaryLabel }]}>
              {`${t.profile.signedInAs} ${me.email}`}
            </Text>
            {me.premium ? (
              <Text style={[textStyle.subhead, { color: semantic.tint, fontWeight: '600' }]}>
                {t.mobile.profile.premium}
              </Text>
            ) : null}
          </View>
        </View>
      </ListSection>

      {/* Hesab: name, home airport, currency (saved together with the passport below) */}
      <ListSection title={t.profile.accountTitle}>
        <View style={{ padding: 16, gap: 16 }}>
          <View>
            <Text style={styles.label}>{t.profile.nameLabel}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              style={field(badFields.includes('displayName'))}
              autoComplete="name"
              maxLength={60}
              accessibilityLabel={t.profile.nameLabel}
            />
          </View>
          <View>
            <Text style={styles.label}>{t.profile.homeAirportLabel}</Text>
            <TextInput
              value={airport}
              onChangeText={(v) => setAirport(v.toUpperCase())}
              style={field(badFields.includes('homeAirport'))}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
              accessibilityLabel={t.profile.homeAirportLabel}
              accessibilityHint={t.profile.homeAirportHint}
            />
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, marginTop: 4 }]}>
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
                  radio
                  label={`${c} · ${t.profile.currencies[c]}`}
                  selected={currency === c}
                  onPress={() => setCurrency(c)}
                />
              ))}
            </View>
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel, marginTop: 4 }]}>
              {t.profile.currencyHint}
            </Text>
          </View>
        </View>
      </ListSection>

      {/* Pasport: country and the optional expiry date */}
      <ListSection title={t.profile.passportLabel}>
        <View style={{ padding: 16, gap: 16 }}>
          <View>
            <Text style={styles.label}>{t.profile.passportCountry}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(session.config?.passports ?? [passport]).map((p) => (
                <Chip
                  key={p}
                  radio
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
            <Text style={[textStyle.footnote, { color: semantic.secondaryLabel }]}>
              {tp.expiryHint}
            </Text>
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
                <Button label={tp.clear} kind="plain" onPress={() => setExpiry('')} />
              </>
            ) : null}
          </View>
        </View>
        <ListRow title={t.passportValidity.menu} onPress={() => router.push('/passport')} />
      </ListSection>

      <View style={{ gap: 8 }}>
        {message ? <Notice text={message.text} tone={message.tone} /> : null}
        {message?.tone === 'warn' && savedWithExpiry ? (
          <Button label={tp.seeResult} kind="plain" onPress={() => router.push('/passport')} />
        ) : null}
        <Button label={t.profile.save} kind="filled" onPress={() => void save()} busy={busy} />
      </View>

      <LanguagePicker />

      {/* Bildirişlər */}
      <ListSection title={t.mobile.push.title}>
        <PushRow />
      </ListSection>
      <HolidayReminderCard />

      <MoreMenu />

      {/* Məlumatlar: sign out; deleting the account is behind a closed row and confirmed twice */}
      <ListSection>
        <ListRow title={t.mobile.profile.signOut} onPress={() => void session.signOut()} />
        <Disclosure title={t.profile.dangerTitle}>
          <DeleteAccount />
        </Disclosure>
      </ListSection>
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
    <View style={{ gap: 10 }}>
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
    </View>
  );
}

function MoreMenu() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const session = useSession();
  const m = t.mobile.menu;
  const items = [
    ...(session.config?.travelMapEnabled && session.me
      ? [{ label: t.travelMap.title, go: () => router.push('/travel-map') }]
      : []),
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
    <ListSection title={t.profile.moreTitle}>
      {items.map((i) => (
        <ListRow key={i.label} title={i.label} onPress={i.go} />
      ))}
    </ListSection>
  );
}

function LanguagePicker() {
  const { t, locale, setLocale } = useI18n();
  return (
    <ListSection>
      <Disclosure title={t.profile.localeLabel} value={LANGUAGE_NAMES[locale]}>
        <View
          accessibilityRole="radiogroup"
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        >
          {LOCALES.map((l) => (
            <Chip
              key={l}
              radio
              label={LANGUAGE_NAMES[l]}
              selected={locale === l}
              onPress={() => isLocale(l) && setLocale(l)}
            />
          ))}
        </View>
      </Disclosure>
    </ListSection>
  );
}

function PushRow() {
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
  if (session.pushToken) return <ListRow title={tp.channelPush} value={tp.on} />;
  return (
    <View style={{ padding: 16, gap: 10 }}>
      <Button label={tp.enable} kind="tinted" busy={busy} onPress={() => void turnOn()} />
      {note ? <Notice text={note} /> : null}
    </View>
  );
}
